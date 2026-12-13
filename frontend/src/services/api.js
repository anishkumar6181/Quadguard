import axios from "axios";

function resolveApiBaseUrl() {
  const raw =
    import.meta.env.VITE_API_BASE_URL ||
    import.meta.env.VITE_API_URL ||
    "http://localhost:5000/api";

  const trimmed = String(raw).trim().replace(/\/+$/, "");
  return trimmed.endsWith("/api") ? trimmed : `${trimmed}/api`;
}

const api = axios.create({
  baseURL: resolveApiBaseUrl(),
  timeout: 12000,
  headers: {
    "Content-Type": "application/json",
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("quadguardToken");

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const requestUrl = error?.config?.url || "";
    if (
      error?.response?.status === 401 &&
      !requestUrl.includes("/auth/login")
    ) {
      localStorage.removeItem("quadguardToken");
      localStorage.removeItem("quadguardSession");
      window.dispatchEvent(new CustomEvent("quadguard:unauthorized"));
    }
    return Promise.reject(error);
  }
);

export const quadguardApi = {
  getHealth: (signal) => api.get("/health", { signal }).then((r) => r.data),

  getInsights: (runId = "latest", signal) =>
    api
      .get("/insights", {
        params: { run_id: runId || "latest", scope: "simulation" },
        headers: {
          "Cache-Control": "no-cache, no-store, max-age=0",
          Pragma: "no-cache",
        },
        signal,
      })
      .then((r) => r.data),

  getSiteOverview: (runId = "latest", signal) =>
    api
      .get("/site/overview", {
        params: { run_id: runId, scope: "simulation" },
        signal,
      })
      .then((r) => r.data),

  getProgress: (runId = "latest", signal) =>
    api
      .get("/progress", {
        params: { run_id: runId, scope: "simulation" },
        signal,
      })
      .then((r) => r.data),

  getProgressHistory: (runId = "latest", signal) =>
    api
      .get("/progress/history", {
        params: { run_id: runId, scope: "simulation" },
        signal,
      })
      .then((r) => r.data),

  getInspections: (params = {}, signal) =>
    api.get("/inspections", { params, signal }).then((r) => r.data),

  getInspectionById: (captureId, runId = "latest", signal) =>
    api
      .get(`/inspections/${encodeURIComponent(captureId)}`, {
        params: { run_id: runId },
        signal,
      })
      .then((r) => r.data),

  getViewpoints: (runId = "latest", signal) =>
    api
      .get("/viewpoints", { params: { run_id: runId }, signal })
      .then((r) => r.data),

  getRounds: (runId = "latest", signal) =>
    api
      .get("/rounds", { params: { run_id: runId }, signal })
      .then((r) => r.data),

  getAlerts: (params = {}, signal) =>
    api.get("/alerts", { params, signal }).then((r) => r.data),

  getLidar: (params = {}, signal) =>
    api.get("/lidar", { params, signal }).then((r) => r.data),

  getReports: (runId = "latest", signal) =>
    api
      .get("/reports", { params: { run_id: runId }, signal })
      .then((r) => r.data),

  downloadReportPdf: (reportId, runId = "latest") =>
    api.get(`/reports/${encodeURIComponent(reportId)}/pdf`, {
      params: { run_id: runId || "latest", scope: "simulation" },
      responseType: "blob",
    }),

  getSettings: (signal) =>
    api.get("/settings", { signal }).then((r) => r.data),

  updateSettings: (payload) =>
    api.patch("/settings", payload).then((r) => r.data),
};

export default api;
