/** @odoo-module **/

import { Component, onMounted, useState } from "@odoo/owl";
import { registry } from "@web/core/registry";
import { useService } from "@web/core/utils/hooks";

export class FolderExplorer extends Component {
    static template = "quan_ly_van_ban.FolderExplorer";

    setup() {
        this.orm = useService("orm");
        this.action = useService("action");
        this.state = useState({
            folders: [],
            documents: [],
            breadcrumb: [],
            currentFolderId: false,
        });
        onMounted(() => this._load());
    }

    async _load() {
        const folderDomain = this.state.currentFolderId
            ? [["parent_id", "=", this.state.currentFolderId]]
            : [["parent_id", "=", false]];
        this.state.folders = await this.orm.searchRead(
            "van_ban.folder",
            folderDomain,
            ["id", "name", "complete_name", "document_count"]
        );

        const docDomain = this.state.currentFolderId
            ? [["folder_id", "=", this.state.currentFolderId]]
            : [["folder_id", "=", false]];
        this.state.documents = await this.orm.searchRead(
            "van_ban.document",
            docDomain,
            ["id", "name", "code", "doc_type", "date", "status", "file_type"]
        );

        await this._loadBreadcrumb();
    }

    async _loadBreadcrumb() {
        this.state.breadcrumb = [];
        if (!this.state.currentFolderId) return;

        const folder = await this.orm.searchRead(
            "van_ban.folder",
            [["id", "=", this.state.currentFolderId]],
            ["id", "name", "parent_path"]
        );
        if (!folder.length) return;

        const current = folder[0];
        const pathIds = (current.parent_path || "").split("/").filter(Boolean).map(Number);
        if (pathIds.length) {
            const parents = await this.orm.searchRead(
                "van_ban.folder",
                [["id", "in", pathIds]],
                ["id", "name"]
            );
            const byId = {};
            parents.forEach((p) => (byId[p.id] = p));
            this.state.breadcrumb = pathIds.map((id) => ({ id, name: byId[id] ? byId[id].name : "" }));
        }
        this.state.breadcrumb.push({ id: current.id, name: current.name });
    }

    async _openFolder(folderId) {
        this.state.currentFolderId = folderId || false;
        await this._load();
    }

    _onFolderClick(folderId) {
        this._openFolder(folderId);
    }

    _onBreadcrumbClick(folderId) {
        this._openFolder(folderId);
    }

    _onBackClick() {
        const crumbs = this.state.breadcrumb;
        const parent = crumbs.length > 1 ? crumbs[crumbs.length - 2] : null;
        this._openFolder(parent ? parent.id : false);
    }

    _onCreateFolder() {
        this.action.doAction({
            type: "ir.actions.act_window",
            name: "Tạo thư mục mới",
            res_model: "van_ban.folder",
            view_mode: "form",
            views: [[false, "form"]],
            target: "new",
            context: {
                default_parent_id: this.state.currentFolderId || false,
            },
        });
    }
}

registry.category("actions").add("folder_explorer", FolderExplorer);
