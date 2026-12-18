import { Component, proxy } from "@odoo/owl";
import { registry } from "@web/core/registry";
import { useService } from "@web/core/utils/hooks";
import { _t } from "@web/core/l10n/translation";
import { ChatbotDialog } from "@quan_ly_van_ban/chatbot/chatbot_dialog";

export class VanBanChatbotSystray extends Component {
    static template = "quan_ly_van_ban.ChatbotSystray";

    setup() {
        this.dialogService = useService("dialog");
    }

    openChatbot() {
        this.dialogService.add(ChatbotDialog, {
            title: _t("Trợ lý ảo"),
            size: "sm",
            contentClass: "o_van_ban_chatbot_modal",
            footer: false,
        });
    }
}

export const vanBanChatbotSystray = {
    Component: VanBanChatbotSystray,
};

registry.category("systray").add("van_ban.chatbot", vanBanChatbotSystray, { sequence: 40 });
