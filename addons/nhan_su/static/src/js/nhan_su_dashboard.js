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

export class NhanSuDashboard extends Component {
    static template = "nhan_su.hr_dashboard_template";
    rootRef = signal.ref();

    setup() {
        this.charts = {};
        onMounted(async () => {
            await loadChartJs();
            const result = await rpc("/dashboard/nhan_su/data", {});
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

    _getTooltipConfig() {
        return {
            backgroundColor: "#ffffff",
            titleColor: "#0f172a",
            bodyColor: "#334155",
            borderColor: "#e2e8f0",
            borderWidth: 1,
            padding: 10,
            cornerRadius: 8,
            boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
        };
    }

    _getBarChartOptions() {
        return {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { tooltip: this._getTooltipConfig(), legend: { display: false } },
            scales: {
                y: { beginAtZero: true, grid: { color: "#e2e8f0" }, ticks: { color: "#64748b" } },
                x: { grid: { display: false }, ticks: { color: "#64748b", maxRotation: 30, minRotation: 0 } },
            },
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
            animation: { duration: 600, easing: "easeOutQuart" },
            resizeDelay: 0,
        };
    }

    _getCenterTextPlugin(value, label) {
        return {
            id: "centerText_" + Math.random().toString(36).substr(2, 6),
            afterDraw: function (chart) {
                const ctx = chart.ctx, width = chart.width, height = chart.height;
                ctx.save();
                ctx.font = "700 20px Inter, ui-sans-serif";
                ctx.fillStyle = "#0f172a";
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                ctx.fillText(value, width / 2, height / 2 - 28);
                ctx.font = "400 12px Inter, ui-sans-serif";
                ctx.fillStyle = "#64748b";
                ctx.fillText(label || "Tổng", width / 2, height / 2 - 8);
                ctx.restore();
            },
        };
    }

    _renderDashboard(data) {
        this._$("#total_employees").textContent = data.total_employees || 0;
        this._$("#avg_age").textContent = (data.avg_age || 0).toFixed(1) + " tuổi";
        this._$("#total_certs").textContent = data.total_certifications || 0;
        let totalProjects = 0;
        if (data.project_dist) totalProjects = Object.values(data.project_dist).reduce((a, b) => a + b, 0);
        this._$("#total_projects").textContent = totalProjects;

        if (typeof Chart !== "undefined") {
            this._renderDepartmentChart(data.emp_by_dept || {});
            this._renderPositionChart(data.emp_by_pos || {});
            this._renderCertificationChart(data.cert_dist || {});
            this._renderProjectChart(data.project_dist || {});
        }
        this._renderAgeGauge(data.avg_age || 0);
        this._renderRecentEmployees(data.recent_employees || []);
    }

    _renderDepartmentChart(data) {
        const ctx = document.getElementById("chart_emp_by_dept");
        if (!ctx) return;
        if (this.charts.deptChart) this.charts.deptChart.destroy();
        let labels = Object.keys(data), values = Object.values(data);
        if (!labels.length) { labels = ["Không có dữ liệu"]; values = [1]; }
        const total = values.reduce((a, b) => a + b, 0);
        this.charts.deptChart = new Chart(ctx, {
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

    _renderPositionChart(data) {
        const ctx = document.getElementById("chart_emp_by_pos");
        if (!ctx) return;
        if (this.charts.posChart) this.charts.posChart.destroy();
        let labels = Object.keys(data).map((label) => {
            if (label.includes("Quản lý Dự án")) return "Quản lý Dự án";
            if (label.includes("Kỹ sư Giải pháp IoT")) return "Kỹ sư IoT";
            if (label.includes("Chuyên viên Vận hành")) return "Ch.viên Vận hành";
            if (label.includes("Chuyên viên QA")) return "Ch.viên QA";
            if (label.includes("Kỹ sư Hệ thống IoT")) return "Kỹ sư Hệ thống";
            if (label.includes("Chuyên viên Kinh doanh")) return "Ch.viên K. doanh";
            return label.length > 20 ? label.substring(0, 18) + "..." : label;
        });
        const values = Object.values(data);
        if (!labels.length) { labels = ["Không có dữ liệu"]; values.length = 0; values.push(0); }
        this.charts.posChart = new Chart(ctx, {
            type: "bar",
            data: {
                labels: labels,
                datasets: [{ label: "Số nhân viên", data: values, backgroundColor: "#3b82f6", borderRadius: 6 }],
            },
            options: this._getBarChartOptions(),
        });
    }

    _renderCertificationChart(data) {
        const ctx = document.getElementById("chart_certs");
        if (!ctx) return;
        if (this.charts.certChart) this.charts.certChart.destroy();
        let labels = Object.keys(data), values = Object.values(data);
        if (!labels.length) { labels = ["Không có dữ liệu"]; values = [1]; }
        const total = values.reduce((a, b) => a + b, 0);
        this.charts.certChart = new Chart(ctx, {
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

    _renderProjectChart(data) {
        const ctx = document.getElementById("chart_projects");
        if (!ctx) return;
        if (this.charts.projectChart) this.charts.projectChart.destroy();
        const labels = Object.keys(data), values = Object.values(data);
        if (labels.length > 0) {
            this.charts.projectChart = new Chart(ctx, {
                type: "bar",
                data: {
                    labels: labels.slice(0, 15),
                    datasets: [{
                        label: "Số gán dự án",
                        data: values.slice(0, 15),
                        backgroundColor: "#14b8a6",
                        borderRadius: 6,
                    }],
                },
                options: Object.assign({}, this._getBarChartOptions(), {
                    indexAxis: "y",
                    scales: {
                        y: { ticks: { font: { size: 10 } } },
                    },
                }),
            });
        }
    }

    _renderAgeGauge(age) {
        const container = this._$("#gauge_age");
        if (!container) return;
        const percentage = Math.min((age / 65) * 100, 100);
        container.innerHTML = `
            <div style="text-align: center; width: 100%; display: flex; flex-direction: column; justify-content: center; align-items: center; height: 100%;">
                <div style="font-size: 40px; font-weight: 700; color: #0f172a;">${age.toFixed(1)}</div>
                <div style="color: #64748b; margin-top: 4px; font-size: 14px;">tuổi trung bình</div>
                <div style="margin-top: 20px; height: 6px; width: 80%; background: #e2e8f0; border-radius: 10px; overflow: hidden;">
                    <div style="height: 100%; width: ${percentage}%; background: linear-gradient(90deg, #3b82f6, #14b8a6);"></div>
                </div>
            </div>
        `;
    }

    _renderRecentEmployees(employees) {
        const container = this._$("#recent_employees");
        if (!container) return;
        if (employees && employees.length > 0) {
            container.innerHTML = employees.map((emp) =>
                `<div class="recent-item"><div class="recent-item-name">${escapeHtml(emp.name)}</div><div class="recent-item-details">${escapeHtml(emp.position)} · ${escapeHtml(emp.department)}</div></div>`
            ).join("");
        } else {
            container.innerHTML = '<div style="text-align: center; padding: 20px; color: #94a3b8;">Không có dữ liệu</div>';
        }
    }
}

registry.category("actions").add("nhan_su_dashboard_action", NhanSuDashboard);
