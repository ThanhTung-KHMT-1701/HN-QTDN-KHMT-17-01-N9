# -*- coding: utf-8 -*-
from odoo import fields, models


class ResConfigSettings(models.TransientModel):
    _inherit = "res.config.settings"

    gemini_api_key = fields.Char(
        string="Gemini API Key",
        config_parameter="nhan_su.gemini_api_key",
        help="API key của Google AI Studio (https://aistudio.google.com/app/apikey). "
        "Nếu để trống, hệ thống sẽ dùng biến môi trường GEMINI_API_KEY.",
    )
    gemini_model = fields.Char(
        string="Gemini Model",
        config_parameter="nhan_su.gemini_model",
        default="gemini-2.5-flash",
        help="Tên model Gemini dùng để trả lời, ví dụ gemini-2.5-flash.",
    )
    chatbot_enabled = fields.Boolean(
        string="Bật chatbot hỏi thông tin nhân sự",
        config_parameter="nhan_su.chatbot_enabled",
        default=True,
    )
