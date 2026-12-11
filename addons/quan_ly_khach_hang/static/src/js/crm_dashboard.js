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

export class CrmDashboard extends Component {
    static template = "quan_ly_khach_hang.crm_dashboard_template";
    rootRef = signal.ref();

    setup() {
        this.charts = {};
        onMounted(async () => {
            await loadChartJs();
            const result = await rpc("/dashboard/crm/data", {});
            if (result.status === "success" && this.rootRef()) {
                this._renderDashboard(result.data);
            } else if (result.status !== "success") {
                console.error("Error:", result.message);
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

    formatCurrency(value) {
        return new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", minimumFractionDigits: 0 }).format(value);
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
                    labels: { color: "#64748b", usePointStyle: true, pointStyle: "circle", padding: 14 },
                },
            },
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
                ctx.fillText(value, width / 2, startY - 16);

                ctx.font = "400 12px Inter, ui-sans-serif, system-ui";
                ctx.fillStyle = "#64748b";
                ctx.fillText(label || "Tổng", width / 2, startY + bigTextHeight / 2 + smallTextHeight / 2 + 4 - 16);

                ctx.restore();
            },
        };
    }

    _renderDashboard(data) {
        this._$("#total_customers").textContent = data.total_customers || 0;
        this._$("#total_revenue").textContent = this.formatCurrency(data.total_expected_revenue || 0);

        let totalContracts = 0;
        if (data.contract_status) {
            totalContracts = Object.values(data.contract_status).reduce((a, b) => a + b, 0);
        }
        this._$("#total_contracts").textContent = totalContracts;
        this._$("#conversion_rate").textContent = (data.conversion_rate || 0).toFixed(1) + "%";

        if (typeof Chart !== "undefined") {
            this._renderCustomerStatusChart(data.customer_status || {});
            this._renderRevenueByTypeChart(data.revenue_by_type || {});
            this._renderQuotationStatusChart(data.quotation_status || {});
            this._renderContractStatusChart(data.contract_status || {});
            this._renderTopCustomersChart(data.top_customers || []);
        }

        this._renderConversionGauge(data.conversion_rate || 0, data.accepted_quotations || 0, data.quotation_count || 0);
    }

    _renderCustomerStatusChart(data) {
        const ctx = document.getElementById("chart_customer_status");
        if (!ctx) return;
        if (this.charts.customerStatusChart) this.charts.customerStatusChart.destroy();

        let labels = Object.keys(data);
        let values = Object.values(data);
        if (!labels.length) { labels = ["Không có dữ liệu"]; values = [1]; }
        const total = values.reduce((a, b) => a + b, 0);

        this.charts.customerStatusChart = new Chart(ctx, {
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

    _renderRevenueByTypeChart(data) {
        const ctx = document.getElementById("chart_revenue_by_type");
        if (!ctx) return;
        if (this.charts.revenueByTypeChart) this.charts.revenueByTypeChart.destroy();

        const labels = Object.keys(data);
        const values = Object.values(data);

        this.charts.revenueByTypeChart = new Chart(ctx, {
            type: "bar",
            data: { labels: labels, datasets: [{ label: "Doanh thu (VNĐ)", data: values, backgroundColor: "#3b82f6", borderRadius: 6 }] },
            options: this._getBarChartOptions(),
        });
    }

    _renderQuotationStatusChart(data) {
        const ctx = document.getElementById("chart_quotation_status");
        if (!ctx) return;
        if (this.charts.quotationStatusChart) this.charts.quotationStatusChart.destroy();

        const labels = Object.keys(data);
        const values = Object.values(data);

        this.charts.quotationStatusChart = new Chart(ctx, {
            type: "bar",
            data: { labels: labels, datasets: [{ label: "Số báo giá", data: values, backgroundColor: "#8b5cf6", borderRadius: 6 }] },
            options: this._getBarChartOptions(),
        });
    }

    _renderContractStatusChart(data) {
        const ctx = document.getElementById("chart_contract_status");
        if (!ctx) return;
        if (this.charts.contractStatusChart) this.charts.contractStatusChart.destroy();

        let labels = Object.keys(data);
        let values = Object.values(data);
        if (!labels.length) { labels = ["Không có dữ liệu"]; values = [1]; }
        const total = values.reduce((a, b) => a + b, 0);

        this.charts.contractStatusChart = new Chart(ctx, {
            type: "doughnut",
            data: {
                labels: labels,
                datasets: [{
                    data: values,
                    backgroundColor: ["#10b981", "#f97316", "#ef4444", "#3b82f6", "#8b5cf6"],
                    borderWidth: 2,
                    borderColor: "#ffffff",
                }],
            },
            plugins: [this._getCenterTextPlugin(total, "Tổng")],
            options: this._getDonutChartOptions(),
        });
    }

    _renderTopCustomersChart(customers) {
        const ctx = document.getElementById("chart_top_customers");
        if (!ctx) return;
        if (this.charts.topCustomersChart) this.charts.topCustomersChart.destroy();

        if (customers && customers.length > 0) {
            this.charts.topCustomersChart = new Chart(ctx, {
                type: "bar",
                data: {
                    labels: customers.map((c) => c.name),
                    datasets: [{ label: "Doanh thu (VNĐ)", data: customers.map((c) => c.revenue), backgroundColor: "#14b8a6", borderRadius: 6 }],
                },
                options: Object.assign({}, this._getBarChartOptions(), { indexAxis: "y" }),
            });
        }
    }

    _renderConversionGauge(rate, accepted, total) {
        const container = this._$("#gauge_conversion");
        if (!container) return;

        const percentage = Math.min(rate, 100);
        container.innerHTML = `
            <div style="text-align: center; width: 100%; display: flex; flex-direction: column; justify-content: center; align-items: center; height: 100%;">
                <div style="font-size: 40px; font-weight: 700; color: #0f172a;">${rate.toFixed(1)}%</div>
                <div style="color: #64748b; margin-top: 4px; font-size: 14px;">${accepted} / ${total} báo giá chấp nhận</div>
                <div style="margin-top: 20px; height: 6px; width: 80%; background: #e2e8f0; border-radius: 10px; overflow: hidden;">
                    <div style="height: 100%; width: ${percentage}%; background: linear-gradient(90deg, #3b82f6, #14b8a6);"></div>
                </div>
            </div>
        `;
    }
}

registry.category("actions").add("crm_dashboard_action", CrmDashboard);
