import { Component, proxy, t, useProps } from "@odoo/owl";
import { Dialog, dialogProps } from "@web/core/dialog/dialog";
import { _t } from "@web/core/l10n/translation";
import { rpc } from "@web/core/network/rpc";

const GREETING = _t(
    "Xin chào! Tôi có thể giúp bạn tra cứu thông tin trong CSDL nhân sự: danh sách nhân viên, đơn vị, chức vụ, quá trình công tác và chứng chỉ - bằng cấp."
);

export class ChatbotDialog extends Dialog {
    static template = "nhan_su.ChatbotDialog";
    static components = { ...Dialog.components };
    static propsSchema = {
        ...dialogProps,
        // The chat window renders its own content instead of a default slot.
        slots: t.any().optional(),
        size: t.selection(["sm", "md", "lg", "xl", "fs", "fullscreen"]).optional("sm"),
    };

    props = useProps(ChatbotDialog.propsSchema);

    setup() {
        super.setup();
        this.state = proxy({
            messages: [{ id: 1, role: "assistant", content: GREETING }],
            draft: "",
            loading: false,
            error: "",
        });
        this.loadHistory();
    }

    async loadHistory() {
        try {
            const { messages } = await rpc("/nhan_su/chatbot/history");
            if (messages && messages.length) {
                this.state.messages = messages.map((message, index) => ({
                    id: message.id ?? index + 1,
                    role: message.role,
                    content: message.content,
                }));
            }
        } catch {
            // Không đọc được lịch sử thì vẫn dùng lời chào mặc định.
        }
    }

    async saveHistory() {
        try {
            await rpc("/nhan_su/chatbot/history/save", {
                messages: this.state.messages.map((message) => ({
                    role: message.role,
                    content: message.content,
                })),
            });
        } catch {
            // Lỗi lưu lịch sử không chặn việc trả lời.
        }
    }

    async clearHistory() {
        this.state.messages = [{ id: Date.now(), role: "assistant", content: GREETING }];
        try {
            await rpc("/nhan_su/chatbot/history/clear");
        } catch {
            // Bỏ qua lỗi, giao diện vẫn đã xóa.
        }
    }

    onKeydown(ev) {
        if (ev.key === "Enter" && !ev.shiftKey) {
            ev.preventDefault();
            this.send();
        }
    }

    async send() {
        const question = this.state.draft.trim();
        if (!question || this.state.loading) {
            return;
        }
        this.state.messages.push({ id: Date.now(), role: "user", content: question });
        this.state.draft = "";
        this.state.loading = true;
        this.state.error = "";

        const history = this.state.messages
            .filter((message) => message.role === "user" || message.role === "assistant")
            .map((message) => ({
                role: message.role === "user" ? "user" : "model",
                content: message.content,
            }));
        history.pop();

        try {
            const { answer } = await rpc("/nhan_su/chatbot/ask", { question, history });
            this.state.messages.push({
                id: Date.now() + 1,
                role: "assistant",
                content: answer || _t("Xin lỗi, tôi chưa tìm được câu trả lời phù hợp."),
            });
        } catch (error) {
            this.state.error =
                error?.data?.message || error?.message || _t("Không gọi được chatbot, vui lòng thử lại.");
        } finally {
            this.state.loading = false;
            this.saveHistory();
        }
    }
}
