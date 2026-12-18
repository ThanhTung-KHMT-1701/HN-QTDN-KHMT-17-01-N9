# -*- coding: utf-8 -*-
from odoo import http
from odoo.http import request


class VanBanChatbotController(http.Controller):
    @http.route('/quan_ly_van_ban/chatbot/ask', type='jsonrpc', auth='user')
    def chatbot_ask(self, question=None, history=None):
        """Trả lời câu hỏi của người dùng về dữ liệu trong kho văn bản."""
        answer = request.env['van_ban.chatbot'].ask(question=question, history=history)
        return {'answer': answer}
