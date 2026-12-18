# -*- coding: utf-8 -*-
import json

from odoo import api, fields, models


class NhanSuChatbotHistory(models.Model):
    """Lịch sử hỏi đáp chatbot nhân sự, lưu theo từng người dùng."""

    _name = "nhan_su.chatbot.history"
    _description = "Lịch sử trò chuyện với chatbot nhân sự"
    _order = "id desc"

    MAX_MESSAGES = 50

    user_id = fields.Many2one(
        "res.users",
        required=True,
        ondelete="cascade",
        index=True,
        string="Người dùng",
    )
    messages = fields.Text(default="[]", string="Nội dung hội thoại")
    updated_at = fields.Datetime(string="Cập nhật lần cuối")

    @api.model
    def _for_user(self, user):
        """Lấy (và tạo nếu chưa có) bản ghi lịch sử của một người dùng."""
        history = self.sudo().search([("user_id", "=", user.id)], limit=1)
        if not history:
            history = self.sudo().create({"user_id": user.id})
        return history

    def get_messages(self):
        self.ensure_one()
        try:
            data = json.loads(self.messages or "[]")
        except ValueError:
            return []
        return data if isinstance(data, list) else []

    def set_messages(self, messages):
        self.ensure_one()
        self.write({
            "messages": json.dumps(messages[-self.MAX_MESSAGES:], ensure_ascii=False),
            "updated_at": fields.Datetime.now(),
        })
