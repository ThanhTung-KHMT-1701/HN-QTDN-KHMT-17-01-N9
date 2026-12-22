import { Component, onMounted, onPatched, proxy, signal, t, useProps } from "@odoo/owl";
import { _t } from "@web/core/l10n/translation";
import { rpc } from "@web/core/network/rpc";

const GREETING = _t(
    "Xin chào! Tôi có thể giúp bạn tra cứu thông tin trong kho văn bản: danh sách văn bản, loại văn bản, trạng thái duyệt, văn bản đến/đi, thư mục, khách hàng liên quan, nội dung OCR và tóm tắt AI."
);

// Lịch sử chat lưu ở localStorage để mở lại panel vẫn tiếp tục được hội thoại
const HISTORY_KEY = "quan_ly_van_ban.chatbot.history";
const MAX_SAVED_MESSAGES = 50;

function loadHistory() {
    try {
        const saved = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
        return Array.isArray(saved) && saved.length ? saved : null;
    } catch {
        return null;
    }
}

/**
 * Panel trợ lý ảo nổi, KHÔNG dùng Dialog modal để người dùng vẫn thao tác
 * bình thường với các chức năng khác của hệ thống khi đang mở chat.
 */
export class ChatbotPanel extends Component {
    static template = "quan_ly_van_ban.ChatbotPanel";

    props = useProps({
        onClose: t.function().optional(() => () => {}),
    });

    messagesRef = signal.ref();
    inputRef = signal.ref();

    setup() {
        const history = loadHistory();
        this.state = proxy({
            messages: history || [{ id: 1, role: "assistant", content: GREETING }],
            draft: "",
            loading: false,
            error: "",
        });
        onMounted(() => {
            this.scrollToBottom();
            this.inputRef()?.focus();
        });
        onPatched(() => this.scrollToBottom());
    }

    close() {
        this.props.onClose();
    }

    saveHistory() {
        try {
            const messages = this.state.messages.slice(-MAX_SAVED_MESSAGES);
            localStorage.setItem(HISTORY_KEY, JSON.stringify(messages));
        } catch {
            // localStorage đầy hoặc bị chặn: bỏ qua, chat vẫn dùng được trong phiên hiện tại
        }
    }

    onKeydown(ev) {
        if (ev.key === "Enter" && !ev.shiftKey) {
            ev.preventDefault();
            this.send();
        }
    }

    autoGrow(ev) {
        const el = ev.target;
        el.style.height = "auto";
        el.style.height = Math.min(el.scrollHeight, 120) + "px";
    }

    scrollToBottom() {
        const container = this.messagesRef();
        if (container) {
            container.scrollTop = container.scrollHeight;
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
        this.saveHistory();

        const history = this.state.messages
            .slice(0, -1)
            .map((message) => ({
                role: message.role === "user" ? "user" : "model",
                content: message.content,
            }));

        try {
            const { answer } = await rpc("/quan_ly_van_ban/chatbot/ask", { question, history });
            this.state.messages.push({
                id: Date.now() + 1,
                role: "assistant",
                content: answer || _t("Xin lỗi, tôi chưa tìm được câu trả lời phù hợp."),
            });
            this.saveHistory();
        } catch (error) {
            this.state.error =
                error?.data?.message || error?.message || _t("Không gọi được chatbot, vui lòng thử lại.");
        } finally {
            this.state.loading = false;
        }
    }

    clearHistory() {
        this.state.messages = [{ id: Date.now(), role: "assistant", content: GREETING }];
        this.state.error = "";
        try {
            localStorage.removeItem(HISTORY_KEY);
        } catch {
            // không xóa được thì thôi, lịch sử cũ sẽ ghi đè ở lần gửi kế tiếp
        }
    }
}
