# -*- coding: utf-8 -*-
from odoo import http
from odoo.http import request


class NhanSuChatbot(http.Controller):
    @http.route("/nhan_su/chatbot/ask", type="jsonrpc", auth="user", methods=["POST"])
    def chatbot_ask(self, question=None, history=None):
        """Trả lời câu hỏi của người dùng về dữ liệu trong CSDL nhân sự."""
        chatbot = request.env["nhan_su.chatbot"]
        answer = chatbot.ask(question=question, history=history)
        return {"answer": answer}

    @http.route("/nhan_su/chatbot/status", type="jsonrpc", auth="user", methods=["POST"])
    def chatbot_status(self):
        """Cho biết chatbot có đang được bật hay không để ẩn/hiện icon."""
        chatbot = request.env["nhan_su.chatbot"]
        return {"enabled": chatbot._chatbot_enabled()}

    @http.route("/nhan_su/chatbot/history", type="jsonrpc", auth="user", methods=["POST"])
    def chatbot_history(self):
        """Trả về lịch sử hỏi đáp đã lưu của người dùng hiện tại."""
        history = request.env["nhan_su.chatbot.history"]._for_user(request.env.user)
        return {"messages": history.get_messages()}

    @http.route("/nhan_su/chatbot/history/save", type="jsonrpc", auth="user", methods=["POST"])
    def chatbot_history_save(self, messages=None):
        """Lưu lịch sử hỏi đáp của người dùng hiện tại."""
        history = request.env["nhan_su.chatbot.history"]._for_user(request.env.user)
        history.set_messages(messages or [])
        return {"messages": history.get_messages()}

    @http.route("/nhan_su/chatbot/history/clear", type="jsonrpc", auth="user", methods=["POST"])
    def chatbot_history_clear(self):
        """Xóa lịch sử hỏi đáp của người dùng hiện tại."""
        history = request.env["nhan_su.chatbot.history"]._for_user(request.env.user)
        history.set_messages([])
        return {"messages": []}
