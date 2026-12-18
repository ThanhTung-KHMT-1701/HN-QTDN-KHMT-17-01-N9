# -*- coding: utf-8 -*-
"""Trợ lý cho chatbot hỏi thông tin trên CSDL nhân sự.

Module này không định nghĩa model mới: nó gom dữ liệu nhân sự thành một
ngữ cảnh văn bản và gửi lên Gemini API để nhận câu trả lời.
"""
import json
import logging
import os

import requests

from odoo import models
from odoo.exceptions import UserError

_logger = logging.getLogger(__name__)

GEMINI_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
DEFAULT_MODEL = "gemini-2.5-flash"
MAX_EMPLOYEES_IN_CONTEXT = 300
REQUEST_TIMEOUT = 60

SYSTEM_PROMPT = """Bạn là trợ lý ảo của hệ thống Quản lý Nhân sự (QLNS) của tổ chức.
Bạn trả lời bằng tiếng Việt, dựa trên duy nhất dữ liệu CSDL nhân sự được cung cấp kèm theo.
Yêu cầu của người dùng có thể liên quan tới: danh sách nhân viên, thông tin cá nhân
(họ tên, mã định danh, ngày sinh, tuổi, quê quán, email, điện thoại), quá trình công tác
(chức vụ, đơn vị, loại chức vụ chính/kiêm nhiệm), chứng chỉ - bằng cấp và danh mục
đơn vị / chức vụ.

Nguyên tắc trả lời:
- Trả lời ngắn gọn, rõ ràng, dùng gạch đầu dòng để liệt kê.
- Không dùng ký hiệu Markdown (không ** in đậm, không ` in nghiêng, không # tiêu đề).
- Nêu rõ họ tên và mã định danh khi nhắc tới một nhân viên cụ thể.
- Tuyệt đối không bịa dữ liệu không có trong CSDL. Nếu dữ liệu không đủ để trả lời,
  hãy nói rõ là chưa có thông tin và gợi ý câu hỏi khác.
- Nếu câu hỏi ngoài phạm vi dữ liệu nhân sự, hãy lịch sự từ chối và giới thiệu
  các chủ đề mình có thể hỗ trợ.
"""


class NhanSuChatbot(models.AbstractModel):
    _name = "nhan_su.chatbot"
    _description = "Trợ lý chatbot hỏi thông tin CSDL nhân sự"

    # ------------------------------------------------------------------
    # Cấu hình
    # ------------------------------------------------------------------
    def _gemini_api_key(self):
        key = (
            self.env["ir.config_parameter"]
            .sudo()
            .get_str("nhan_su.gemini_api_key")
            or os.environ.get("GEMINI_API_KEY")
            or ""
        )
        return key.strip()

    def _gemini_model(self):
        model = (
            self.env["ir.config_parameter"]
            .sudo()
            .get_str("nhan_su.gemini_model")
            or os.environ.get("GEMINI_MODEL")
            or DEFAULT_MODEL
        )
        return model.strip() or DEFAULT_MODEL

    def _chatbot_enabled(self):
        return self.env["ir.config_parameter"].sudo().get_bool(
            "nhan_su.chatbot_enabled", True
        )

    # ------------------------------------------------------------------
    # Gom dữ liệu CSDL
    # ------------------------------------------------------------------
    def _context_data(self):
        """Trả về dữ liệu CSDL nhân sự dưới dạng dict để đưa vào prompt."""
        DonVi = self.env["don_vi"]
        ChucVu = self.env["chuc_vu"]
        NhanVien = self.env["nhan_vien"]
        LichSuCongTac = self.env["lich_su_cong_tac"]
        DanhSachChungChi = self.env["danh_sach_chung_chi_bang_cap"]

        don_vi_counts = {}
        for don_vi, count in LichSuCongTac._read_group(
            [("don_vi_id", "!=", False)],
            groupby=["don_vi_id"],
            aggregates=["__count"],
        ):
            don_vi_counts[don_vi.id] = count

        chuc_vu_counts = {}
        for chuc_vu, count in LichSuCongTac._read_group(
            [("chuc_vu_id", "!=", False)],
            groupby=["chuc_vu_id"],
            aggregates=["__count"],
        ):
            chuc_vu_counts[chuc_vu.id] = count

        employees = NhanVien.search([], order="ma_dinh_danh", limit=MAX_EMPLOYEES_IN_CONTEXT)
        lich_su = LichSuCongTac.search([("nhan_vien_id", "in", employees.ids)])
        chung_chi = DanhSachChungChi.search([("nhan_vien_id", "in", employees.ids)])

        lich_su_by_employee = {}
        for record in lich_su:
            lich_su_by_employee.setdefault(record.nhan_vien_id.id, []).append(
                {
                    "chuc_vu": record.chuc_vu_id.ten_chuc_vu or "",
                    "don_vi": record.don_vi_id.ten_don_vi or "",
                    "loai_chuc_vu": record.loai_chuc_vu or "",
                }
            )

        chung_chi_by_employee = {}
        for record in chung_chi:
            chung_chi_by_employee.setdefault(record.nhan_vien_id.id, []).append(
                {
                    "ten": record.chung_chi_bang_cap_id.ten_chung_chi_bang_cap or "",
                    "ghi_chu": record.ghi_chu or "",
                }
            )

        employee_data = []
        for employee in employees:
            employee_data.append(
                {
                    "ma_dinh_danh": employee.ma_dinh_danh or "",
                    "ho_va_ten": employee.ho_va_ten or "",
                    "ngay_sinh": employee.ngay_sinh.strftime("%d/%m/%Y")
                    if employee.ngay_sinh
                    else "",
                    "tuoi": employee.tuoi or 0,
                    "que_quan": employee.que_quan or "",
                    "email": employee.email or "",
                    "so_dien_thoai": employee.so_dien_thoai or "",
                    "lich_su_cong_tac": lich_su_by_employee.get(employee.id, []),
                    "chung_chi_bang_cap": chung_chi_by_employee.get(employee.id, []),
                }
            )

        total_employees = NhanVien.search_count([])
        return {
            "tong_so_nhan_vien": total_employees,
            "so_nhan_vien_duoc_hien_thi": len(employee_data),
            "danh_muc_don_vi": [
                {
                    "ma_don_vi": record.ma_don_vi or "",
                    "ten_don_vi": record.ten_don_vi or "",
                    "so_nguoi_cong_tac": don_vi_counts.get(record.id, 0),
                }
                for record in DonVi.search([], order="ma_don_vi")
            ],
            "danh_muc_chuc_vu": [
                {
                    "ma_chuc_vu": record.ma_chuc_vu or "",
                    "ten_chuc_vu": record.ten_chuc_vu or "",
                    "so_nguoi_cong_tac": chuc_vu_counts.get(record.id, 0),
                }
                for record in ChucVu.search([], order="ma_chuc_vu")
            ],
            "nhan_vien": employee_data,
        }

    def _build_prompt(self):
        data = self._context_data()
        return (
            "Dưới đây là dữ liệu CSDL nhân sự hiện có trong hệ thống (JSON):\n"
            + json.dumps(data, ensure_ascii=False, indent=2)
        )

    # ------------------------------------------------------------------
    # Gọi Gemini
    # ------------------------------------------------------------------
    def ask(self, question, history=None):
        """Gửi câu hỏi lên Gemini và trả về câu trả lời (string)."""
        if not self._chatbot_enabled():
            raise UserError("Chatbot nhân sự hiện đang tắt. Bật lại trong Cài đặt > QLNS.")

        api_key = self._gemini_api_key()
        if not api_key:
            raise UserError(
                "Chưa cấu hình Gemini API key. Vào Cài đặt > QLNS > Chatbot và điền "
                "API key, hoặc đặt biến môi trường GEMINI_API_KEY."
            )

        question = (question or "").strip()
        if not question:
            raise UserError("Vui lòng nhập câu hỏi.")

        model = self._gemini_model()
        contents = []
        for message in history or []:
            role = message.get("role")
            content = (message.get("content") or "").strip()
            if not content or role not in ("user", "model"):
                continue
            contents.append({"role": role, "parts": [{"text": content}]})
        contents.append({"role": "user", "parts": [{"text": question}]})

        payload = {
            "system_instruction": {
                "parts": [{"text": f"{SYSTEM_PROMPT}\n\n{self._build_prompt()}"}]
            },
            "contents": contents,
            "generationConfig": {"temperature": 0.2, "max_output_tokens": 2048},
        }

        try:
            response = requests.post(
                GEMINI_ENDPOINT.format(model=model),
                headers={
                    "Content-Type": "application/json",
                    "x-goog-api-key": api_key,
                },
                data=json.dumps(payload),
                timeout=REQUEST_TIMEOUT,
            )
        except requests.RequestException as error:
            _logger.warning("Không gọi được Gemini API: %s", error)
            raise UserError(f"Không kết nối được tới Gemini API: {error}") from error

        if response.status_code != 200:
            _logger.warning("Gemini API trả về lỗi %s: %s", response.status_code, response.text[:500])
            detail = ""
            try:
                error_info = response.json().get("error") or {}
                detail = (error_info.get("message") or "").strip()
            except Exception:  # noqa: BLE001 - chỉ để hiển thị thông báo lỗi
                detail = response.text.strip()[:300]
            message = (
                "Gemini API trả về lỗi "
                f"{response.status_code}. Vui lòng kiểm tra lại API key và tên model."
            )
            if detail:
                message += f" ({detail})"
            raise UserError(message)

        data = response.json()
        answer = ""
        for candidate in data.get("candidates") or []:
            for part in (candidate.get("content") or {}).get("parts") or []:
                if part.get("thought"):
                    # gemini-2.5 trả kèm phần suy nghĩ, không hiển thị cho người dùng.
                    continue
                answer += part.get("text") or ""
        answer = answer.strip()
        if not answer:
            raise UserError("Gemini không trả về nội dung nào cho câu hỏi này.")
        return answer

    def get_context(self):
        """Trả về ngữ cảnh CSDL (dùng để hiển thị/gợi ý trong giao diện)."""
        return self._build_prompt()
