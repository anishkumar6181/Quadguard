import { useState } from "react";
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Clock,
  Filter,
  Smartphone,
} from "lucide-react";

import { useSimulation } from "../context/simulationStore";
import {
  formatAlertTypeLabel,
  formatCompactBatchLabel,
  formatIstAlertTimestamp,
  formatPhoneStatusLabel,
} from "../utils/format";
import {
  ConnectionErrorBanner,
  SyncStatusBadge,
} from "../components/CloudTelemetrySections";

function Alerts() {
  const {
    selectedRunOption,
    setSelectedRunOption,
    data,
    loading,
    isRefreshing,
    error,
    isStale,
    lastUpdated,
    refresh,
  } = useSimulation();

  const [filters, setFilters] = useState({
    type: "",
    phone_status: "",
    page: 1,
    limit: 20,
  });

  const handleFilterChange = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value, page: 1 }));
  };

  if (loading && !data) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-blue-100 border-t-blue-600" />
          <p className="mt-4 text-sm text-slate-500">
            Loading alerts from AWS...
          </p>
        </div>
      </div>
    );
  }

  const allAlerts = data?.alerts || [];
  let filtered = allAlerts;
  if (filters.type) {
    filtered = filtered.filter((a) => a.type === filters.type);
  }
  if (filters.phone_status) {
    filtered = filtered.filter((a) => a.phone_status === filters.phone_status);
  }

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / filters.limit));
  const safePage = Math.min(filters.page, totalPages);
  const offset = (safePage - 1) * filters.limit;
  const items = filtered.slice(offset, offset + filters.limit);

  const sentCount = allAlerts.filter((a) =>
    ["sent", "sent_late"].includes(a.phone_status)
  ).length;

  const phoneBadgeClass = (status) => {
    if (status === "sent") return "bg-green-50 text-green-700";
    if (status === "sent_late" || status === "queued") {
      return "bg-amber-50 text-amber-700";
    }
    return "bg-red-50 text-red-700";
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#17233c]">Alerts</h1>
          <p className="mt-1 text-sm text-gray-500">
            Monitor unexpected changes, stalled work and notification delivery
            status
          </p>
        </div>

        <SyncStatusBadge
          selectedRunOption={selectedRunOption}
          onSelectRun={setSelectedRunOption}
          simulations={data?.simulations || []}
          runs={data?.runs || []}
          simulationId={data?.simulation_id}
          batchCount={data?.batch_count}
          activeRunId={data?.run_id}
          latestRunId={data?.latest_run_id}
          lastUpdated={lastUpdated}
          error={error}
          isStale={isStale}
          isRefreshing={isRefreshing}
          onRefresh={refresh}
        />
      </div>

      <ConnectionErrorBanner
        error={error}
        isStale={isStale}
        onRetry={refresh}
      />

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">
                Active Alerts
              </p>
              <h2 className="mt-2 text-3xl font-bold text-slate-800">
                {allAlerts.length}
              </h2>
            </div>
            <div className="rounded-xl bg-amber-50 p-3 text-amber-600">
              <AlertTriangle size={22} />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">
                Active Simulation
              </p>
              <h2 className="mt-2 truncate font-mono text-lg font-bold text-slate-800">
                {data?.simulation_id || data?.run_id || "N/A"}
              </h2>
            </div>
            <div className="rounded-xl bg-blue-50 p-3 text-blue-600">
              <BellRing size={22} />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">
                Phone Notifications Sent
              </p>
              <h2 className="mt-2 text-3xl font-bold text-slate-800">
                {sentCount}
              </h2>
            </div>
            <div className="rounded-xl bg-green-50 p-3 text-green-600">
              <Smartphone size={22} />
            </div>
          </div>
        </div>
      </div>

      {/* Filters & Alert List */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-800">
              Alert History & Delivery
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {total} {total === 1 ? "alert" : "alerts"} in{" "}
              {data?.simulation_id || data?.run_id || "selected simulation"}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Filter size={15} className="text-slate-400" />
            <select
              value={filters.type}
              onChange={(e) => handleFilterChange("type", e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 outline-none focus:border-blue-400"
            >
              <option value="">All Types</option>
              <option value="unexpected_change">Unexpected Change</option>
              <option value="work_stalled">Work Stalled</option>
            </select>

            <select
              value={filters.phone_status}
              onChange={(e) =>
                handleFilterChange("phone_status", e.target.value)
              }
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 outline-none focus:border-blue-400"
            >
              <option value="">All Phone Statuses</option>
              <option value="sent">Sent</option>
              <option value="sent_late">Sent Late</option>
              <option value="queued">Queued</option>
              <option value="failed">Failed</option>
            </select>
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {items.length === 0 ? (
            <div className="p-10 text-center">
              <CheckCircle2
                className="mx-auto mb-3 text-slate-300"
                size={36}
              />
              <h3 className="text-base font-semibold text-slate-700">
                No alerts found
              </h3>
              <p className="mt-1 text-sm text-slate-500">
                No construction site alerts match the selected filters in this
                simulation.
              </p>
            </div>
          ) : (
            items.map((alert) => {
              const batchLabel = formatCompactBatchLabel(alert.batch_run_id);
              const typeTone =
                alert.type === "unexpected_change"
                  ? "bg-amber-50 text-amber-700"
                  : "bg-blue-50 text-blue-700";

              return (
                <div
                  key={alert.alert_id}
                  className="flex flex-col justify-between gap-3 p-5 transition hover:bg-slate-50 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-800">
                        {alert.title}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${typeTone}`}
                      >
                        {formatAlertTypeLabel(alert.type)}
                      </span>
                    </div>

                    <p className="text-xs leading-5 text-slate-600">
                      {alert.message}
                    </p>

                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                      {alert.global_seq !== null && (
                        <span>Inspection #{alert.global_seq}</span>
                      )}
                      {batchLabel && (
                        <span title={alert.batch_run_id || undefined}>
                          · {batchLabel}
                          {alert.seq !== null ? ` #${alert.seq}` : ""}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col items-start gap-1.5 sm:items-end">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${phoneBadgeClass(
                        alert.phone_status
                      )}`}
                    >
                      <Smartphone size={13} />
                      Phone: {formatPhoneStatusLabel(alert.phone_status)}
                    </span>

                    <span className="flex items-center gap-1 text-xs text-slate-500">
                      <Clock size={12} className="text-slate-400" />
                      {formatIstAlertTimestamp(alert.timestamp)}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-5 py-3 text-xs text-slate-500">
          <span>
            Page {safePage} of {totalPages} ({total} alerts)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() =>
                setFilters((prev) => ({
                  ...prev,
                  page: Math.max(1, safePage - 1),
                }))
              }
              className="rounded-lg border border-slate-200 bg-white px-3 py-1 font-semibold disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() =>
                setFilters((prev) => ({
                  ...prev,
                  page: Math.min(totalPages, safePage + 1),
                }))
              }
              className="rounded-lg border border-slate-200 bg-white px-3 py-1 font-semibold disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Alerts;
