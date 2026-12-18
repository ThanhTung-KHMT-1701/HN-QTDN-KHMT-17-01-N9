import { Component, proxy } from "@odoo/owl";
import { registry } from "@web/core/registry";
import { useService } from "@web/core/utils/hooks";
import { _t } from "@web/core/l10n/translation";
import { rpc } from "@web/core/network/rpc";
import { ChatbotDialog } from "@nhan_su/chatbot/chatbot_dialog";

export class ChatbotSystray extends Component {
    static template = "nhan_su.ChatbotSystray";

    setup() {
        this.dialogService = useService("dialog");
        this.state = proxy({ enabled: true });
        this.checkEnabled();
    }

    async checkEnabled() {
        try {
            const { enabled } = await rpc("/nhan_su/chatbot/status");
            this.state.enabled = enabled;
        } catch {
            this.state.enabled = true;
        }
    }

    openChatbot() {
        this.dialogService.add(ChatbotDialog, {
            title: _t("Trợ lý Nhân sự"),
            size: "sm",
            contentClass: "o_nhan_su_chatbot_modal",
        });
    }
}

export const nhanSuChatbotSystray = {
    Component: ChatbotSystray,
};

registry.category("systray").add("nhan_su.chatbot", nhanSuChatbotSystray, { sequence: 40 });
