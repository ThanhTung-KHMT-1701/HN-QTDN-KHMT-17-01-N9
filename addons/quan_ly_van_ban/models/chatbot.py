# -*- coding: utf-8 -*-
"""Trợ lý chatbot hỏi thông tin bên trong kho văn bản.

Không định nghĩa model dữ liệu mới: gom thông tin văn bản thành ngữ cảnh
văn bản rồi gửi lên Gemini (qua AIHelper sẵn có của dự án) để trả lời.
"""
import json
import logging
import os
import sys

from odoo import models
from odoo.exceptions import UserError

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '../..'))
from smart_biz_services.ai_helper import AIHelper  # noqa: E402

_logger = logging.getLogger(__name__)

MAX_DOCUMENTS_IN_CONTEXT = 100
MAX_TEXT_PER_DOCUMENT = 600
MAX_QUESTION_LENGTH = 2000

SYSTEM_PROMPT = """Bạn là trợ lý ảo của hệ thống Quản lý văn bản.
Bạn trả lời bằng tiếng Việt, dựa trên duy nhất dữ liệu văn bản được cung cấp kèm theo.
Bạn phụ trách toàn bộ các chức năng của phân hệ Quản lý văn bản: danh sách văn bản
(mã, tiêu đề, loại, trạng thái nháp/chờ duyệt/đã duyệt/lưu trữ, khách hàng, ngày,
nội dung OCR, tóm tắt AI), thư mục, công văn đến và đi, danh mục loại văn bản,
quy trình xử lý và lịch sử phê duyệt.

Nguyên tắc trả lời:
- Trả lời ngắn gọn, rõ ràng, dùng gạch đầu dòng để liệt kê.
- Không dùng ký hiệu Markdown (không ** in đậm, không # tiêu đề).
- Nêu rõ mã văn bản và tiêu đề khi nhắc tới một văn bản cụ thể.
- Tuyệt đối không bịa dữ liệu không có trong kho văn bản. Nếu dữ liệu không đủ để trả lời,
  hãy nói rõ là chưa có thông tin và gợi ý câu hỏi khác.
- Nếu câu hỏi ngoài phạm vi văn bản, hãy lịch sự từ chối và giới thiệu các chủ đề có thể hỗ trợ.
"""


class VanBanChatbot(models.AbstractModel):
    _name = 'van_ban.chatbot'
    _description = 'Trợ lý chatbot hỏi thông tin văn bản'

    def _context_data(self):
        """Trả về dữ liệu kho văn bản dưới dạng dict để đưa vào prompt."""
        Document = self.env['van_ban.document']
        status_labels = dict(Document._fields['status'].selection)
        doc_type_labels = dict(Document._fields['doc_type'].selection)

        documents = Document.search(
            [], order='date desc, id desc', limit=MAX_DOCUMENTS_IN_CONTEXT
        )

        document_data = []
        for doc in documents:
            text = doc.ai_summary or doc.ocr_text or ''
            document_data.append({
                'ma_van_ban': doc.code or '',
                'tieu_de': doc.name or '',
                'loai': doc.loai_van_ban_id.ten_loai_van_ban if doc.loai_van_ban_id else doc_type_labels.get(doc.doc_type, ''),
                'trang_thai': status_labels.get(doc.status, ''),
                'khach_hang': doc.customer_id.name or '',
                'ngay': doc.date.strftime('%d/%m/%Y') if doc.date else '',
                'trang_thai_ocr': dict(doc._fields['ocr_status'].selection).get(doc.ocr_status, ''),
                'noi_dung': text[:MAX_TEXT_PER_DOCUMENT],
            })

        return {
            'tong_so_van_ban': Document.search_count([]),
            'so_van_ban_duoc_hien_thi': len(document_data),
            'theo_trang_thai': {
                label: Document.search_count([('status', '=', key)])
                for key, label in status_labels.items()
            },
            'theo_loai_van_ban': [
                {'ma': loai.ma_loai_van_ban or '', 'ten': loai.ten_loai_van_ban or '',
                 'so_van_ban': Document.search_count([('loai_van_ban_id', '=', loai.id)])}
                for loai in self.env['loai_van_ban'].search([], order='ma_loai_van_ban')
            ],
            'van_ban_den': self.env['van_ban_den'].search_count([]),
            'van_ban_di': self.env['van_ban_di'].search_count([]),
            'so_thu_muc': self.env['van_ban.folder'].search_count([]),
            'quy_trinh_xu_ly': [
                {'ten': routing.name or '', 'cong_doan': routing.stage or '',
                 'phu_trach': routing.assigned_to.name or ''}
                for routing in self.env['van_ban.routing'].search([], limit=50)
            ],
            'lich_su_phe_duyet': [
                {'van_ban': approval.document_id.code or '',
                 'trang_thai': approval.status or '',
                 'nguoi_duyet': approval.approver_id.name or '',
                 'y_kien': (approval.comment or '')[:200]}
                for approval in self.env['van_ban.approval'].search([], order='id desc', limit=50)
            ],
            'van_ban': document_data,
        }

    def _build_prompt(self, question, history=None):
        data = self._context_data()
        parts = [
            "Dưới đây là dữ liệu kho văn bản hiện có trong hệ thống (JSON):",
            json.dumps(data, ensure_ascii=False, indent=2),
        ]
        if history:
            lines = []
            for message in history[-10:]:
                role = 'Người hỏi' if message.get('role') == 'user' else 'Trợ lý'
                content = (message.get('content') or '').strip()
                if content:
                    lines.append(f"{role}: {content}")
            if lines:
                parts.append("Hội thoại trước đó:\n" + "\n".join(lines))
        parts.append(f"Câu hỏi mới: {question}")
        return "\n\n".join(parts)

    def ask(self, question, history=None):
        """Gửi câu hỏi lên Gemini và trả về câu trả lời (string)."""
        question = (question or '').strip()[:MAX_QUESTION_LENGTH]
        if not question:
            raise UserError("Vui lòng nhập câu hỏi.")

        # AIHelper là service dùng chung của dự án (smart_biz_services).
        answer = AIHelper()._call_gemini(
            f"{SYSTEM_PROMPT}\n\n{self._build_prompt(question, history)}",
            max_tokens=800,
        )
        if not answer:
            return (
                "Xin lỗi, hiện chưa gọi được trợ lý AI. Vui lòng kiểm tra cấu hình "
                "GEMINI_API_KEY trong file .env ở thư mục gốc dự án rồi thử lại."
            )
        return answer.strip()
