import { Component, proxy } from "@odoo/owl";
import { registry } from "@web/core/registry";
import { ChatbotPanel } from "@quan_ly_van_ban/chatbot/chatbot_dialog";

export class VanBanChatbotSystray extends Component {
    static template = "quan_ly_van_ban.ChatbotSystray";
    static components = { ChatbotPanel };

    setup() {
        this.state = proxy({ opened: false });
    }

    toggleChatbot() {
        this.state.opened = !this.state.opened;
    }

    closeChatbot() {
        this.state.opened = false;
    }
}

export const vanBanChatbotSystray = {
    Component: VanBanChatbotSystray,
};

registry.category("systray").add("van_ban.chatbot", vanBanChatbotSystray, { sequence: 40 });
