/** @odoo-module **/

import { Component, onMounted, onWillUnmount, signal } from "@odoo/owl";
import { registry } from "@web/core/registry";
import { rpc } from "@web/core/network/rpc";

function loadChartJs() {
    return new Promise((resolve) => {
        if (typeof Chart !== "undefined") {
            return resolve();
        }
        const script = document.createElement("script");
        script.src = "https://cdn.jsdelivr.net/npm/chart.js@3.9.1/dist/chart.min.js";
        script.onload = resolve;
        script.onerror = resolve;
        document.head.appendChild(script);
    });
}

function escapeHtml(text) {
    if (!text) return "";
    const map = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
    return String(text).replace(/[&<>"']/g, (m) => map[m]);
}

export class VanBanDashboard extends Component {
    static template = "quan_ly_van_ban.document_dashboard_template";
    rootRef = signal.ref();

    setup() {
        this.charts = {};
        onMounted(async () => {
            await loadChartJs();
            const result = await rpc("/dashboard/van_ban/data", {});
            if (result.status === "success" && this.rootRef()) {
                this._renderDashboard(result.data);
            }
        });
        onWillUnmount(() => {
            Object.values(this.charts).forEach((chart) => {
                if (chart && chart.destroy) chart.destroy();
            });
        });
    }

    _$(selector) {
        return this.rootRef()?.querySelector(selector) || null;
    }

    _setText(selector, value) {
        const el = this._$(selector);
        if (el) {
            el.textContent = value;
        }
    }

    _getTooltipConfig() {
        return {
            backgroundColor: "#ffffff",
            titleColor: "#0f172a",
            bodyColor: "#334155",
            borderColor: "#e2e8f0",
            borderWidth: 1,
            padding: 10,
            cornerRadius: 8,
        };
    }

    _getAxisConfig() {
        return {
            grid: { color: "#e2e8f0", borderColor: "#e2e8f0", drawBorder: false },
            ticks: { color: "#64748b", padding: 10 },
        };
    }

    _getBarChartOptions() {
        return {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { tooltip: this._getTooltipConfig(), legend: { display: false } },
            scales: { x: this._getAxisConfig(), y: Object.assign({}, this._getAxisConfig(), { beginAtZero: true }) },
            animation: { duration: 600, easing: "easeOutQuart" },
        };
    }

    _getDonutChartOptions() {
        return {
            responsive: true,
            maintainAspectRatio: false,
            cutout: "62%",
            plugins: {
                tooltip: this._getTooltipConfig(),
                legend: {
                    position: "bottom",
                    align: "center",
                    maxWidth: 280,
                    labels: {
                        color: "#64748b",
                        usePointStyle: true,
                        pointStyle: "circle",
                        padding: 12,
                        font: { size: 11 },
                    },
                },
            },
            hoverOffset: 12,
            animation: { duration: 600, easing: "easeOutQuart" },
            resizeDelay: 0,
        };
    }

    _getCenterTextPlugin(value, label) {
        return {
            id: "centerText_" + Math.random().toString(36).substr(2, 6),
            afterDraw: function (chart) {
                const ctx = chart.ctx;
                const width = chart.width;
                const height = chart.height;

                ctx.save();
                ctx.font = "700 20px Inter, ui-sans-serif, system-ui";
                const bigTextMetrics = ctx.measureText(value);
                const bigTextHeight = bigTextMetrics.actualBoundingBoxAscent + bigTextMetrics.actualBoundingBoxDescent;

                ctx.font = "400 12px Inter, ui-sans-serif, system-ui";
                const smallTextMetrics = ctx.measureText(label || "Tổng");
                const smallTextHeight = smallTextMetrics.actualBoundingBoxAscent + smallTextMetrics.actualBoundingBoxDescent;

                const totalTextHeight = bigTextHeight + smallTextHeight + 4;
                const centerY = height / 2;
                const startY = centerY - totalTextHeight / 2 + bigTextHeight / 2;

                ctx.font = "700 20px Inter, ui-sans-serif, system-ui";
                ctx.fillStyle = "#0f172a";
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                ctx.fillText(value, width / 2, startY);

                ctx.font = "400 12px Inter, ui-sans-serif, system-ui";
                ctx.fillStyle = "#64748b";
                ctx.fillText(label || "Tổng", width / 2, startY + bigTextHeight / 2 + smallTextHeight / 2 + 4);

                ctx.restore();
            },
        };
    }

    _renderDashboard(data) {
        this._setText("#total_documents", data.total_docs || 0);
        this._setText("#approved_docs", data.approved_docs || 0);
        this._setText("#pending_docs", data.pending_docs || 0);
        this._setText("#draft_docs", data.draft_docs || 0);
        this._setText("#archived_docs", data.archived_docs || 0);
        this._setText("#ocr_completed", data.ocr_completed || 0);
        this._setText("#incoming_docs", data.incoming || 0);
        this._setText("#outgoing_docs", data.outgoing || 0);

        if (typeof Chart !== "undefined") {
            this._renderTypeChart(data.doc_by_type || {});
            this._renderStatusChart(data.doc_status || {});
            this._renderInOutChart(data.incoming || 0, data.outgoing || 0);
            this._renderAIChart(data.ai_docs || 0, data.total_docs || 0);
        }

        this._renderApprovalGauge(data.approval_rate || 0, data.approved_docs || 0, data.total_docs || 0);
        this._renderRecentDocuments(data.recent_docs || []);
    }

    _renderTypeChart(data) {
        const ctx = document.getElementById("chart_doc_by_type");
        if (!ctx) return;
        if (this.charts.typeChart) this.charts.typeChart.destroy();
        let labels = Object.keys(data), values = Object.values(data);
        if (!labels.length) { labels = ["Không có dữ liệu"]; values = [1]; }
        const total = values.reduce((a, b) => a + b, 0);
        this.charts.typeChart = new Chart(ctx, {
            type: "doughnut",
            data: {
                labels: labels,
                datasets: [{
                    data: values,
                    backgroundColor: ["#3b82f6", "#14b8a6", "#8b5cf6", "#f97316", "#ec4899", "#eab308"],
                    borderWidth: 2,
                    borderColor: "#ffffff",
                }],
            },
            plugins: [this._getCenterTextPlugin(total, "Tổng")],
            options: this._getDonutChartOptions(),
        });
    }

    _renderStatusChart(data) {
        const ctx = document.getElementById("chart_doc_status");
        if (!ctx) return;
        if (this.charts.statusChart) this.charts.statusChart.destroy();
        const labels = Object.keys(data), values = Object.values(data);
        this.charts.statusChart = new Chart(ctx, {
            type: "bar",
            data: { labels: labels, datasets: [{ label: "Số văn bản", data: values, backgroundColor: "#3b82f6", borderRadius: 6 }] },
            options: this._getBarChartOptions(),
        });
    }

    _renderInOutChart(incoming, outgoing) {
        const ctx = document.getElementById("chart_incoming_outgoing");
        if (!ctx) return;
        if (this.charts.inOutChart) this.charts.inOutChart.destroy();
        const values = [incoming, outgoing];
        const total = values.reduce((a, b) => a + b, 0);
        this.charts.inOutChart = new Chart(ctx, {
            type: "doughnut",
            data: {
                labels: ["Văn bản Đến", "Văn bản Đi"],
                datasets: [{
                    data: values,
                    backgroundColor: ["#10b981", "#f97316"],
                    borderWidth: 2,
                    borderColor: "#ffffff",
                }],
            },
            plugins: [this._getCenterTextPlugin(total, "Tổng")],
            options: this._getDonutChartOptions(),
        });
    }

    _renderAIChart(aiDocs, totalDocs) {
        const ctx = document.getElementById("chart_ai_summary");
        if (!ctx) return;
        if (this.charts.aiChart) this.charts.aiChart.destroy();
        this.charts.aiChart = new Chart(ctx, {
            type: "bar",
            data: {
                labels: ["Có OCR", "Chưa OCR"],
                datasets: [{
                    label: "Số văn bản",
                    data: [aiDocs, totalDocs - aiDocs],
                    backgroundColor: ["#3b82f6", "#e2e8f0"],
                    borderRadius: 6,
                }],
            },
            options: this._getBarChartOptions(),
        });
    }

    _renderApprovalGauge(rate, approved, total) {
        const container = this._$("#gauge_approval");
        if (!container) return;
        container.innerHTML = `
            <div style="text-align: center; width: 100%; display: flex; flex-direction: column; justify-content: center; align-items: center; height: 100%;">
                <div style="font-size: 40px; font-weight: 700; color: #0f172a;">${rate.toFixed(1)}%</div>
                <div style="color: #64748b; margin-top: 4px; font-size: 14px;">${approved} / ${total} văn bản phê duyệt</div>
                <div style="margin-top: 20px; height: 6px; width: 80%; background: #e2e8f0; border-radius: 10px; overflow: hidden;">
                    <div style="height: 100%; width: ${rate}%; background: linear-gradient(90deg, #3b82f6, #14b8a6);"></div>
                </div>
            </div>
        `;
    }

    _renderRecentDocuments(docs) {
        const container = this._$("#recent_documents");
        if (!container) return;
        if (docs.length > 0) {
            container.innerHTML = docs.map((doc) => `
                <div class="recent-item">
                    <div>
                        <div class="recent-item-name">${escapeHtml(doc.name)}</div>
                        <div class="recent-item-meta">
                            <span>${escapeHtml(doc.doc_type)}</span> · <span>${escapeHtml(doc.responsible)}</span>
                        </div>
                        <div class="recent-item-date">${doc.created}</div>
                    </div>
                    <span class="recent-item-status">${doc.status}</span>
                </div>
            `).join("");
        } else {
            container.innerHTML = '<div class="loading-spinner"><i class="fa fa-folder-open"></i><div>Không có văn bản gần đây.</div></div>';
        }
    }
}

registry.category("actions").add("van_ban_dashboard_action", VanBanDashboard);
