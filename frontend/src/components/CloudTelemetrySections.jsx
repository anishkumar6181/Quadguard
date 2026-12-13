import { useState } from "react";
import {
  BellRing,
  CameraOff,
  CheckCircle2,
  Clock,
  Eye,
  Filter,
  History,
  Radar,
  RefreshCw,
  Sparkles,
  WifiOff,
  X,
} from "lucide-react";
import {
  formatAlertTypeLabel,
  formatCompactBatchLabel,
  formatIstAlertTimestamp,
  formatPhoneStatusLabel,
  formatSimulationOptionLabel,
  formatTimestamp,
} from "../utils/format";

export function SyncStatusBadge({
  selectedRunOption = "latest",
  onSelectRun,
  simulations = [],
  runs = [],
  simulationId,
  batchCount,
  activeRunId,
  latestRunId,
  lastUpdated,
  error,
  isStale,
  isRefreshing,
  onRefresh,
}) {
  const dropdownItems =
    Array.isArray(simulations) && simulations.length > 0 ? simulations : runs;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {/* Simulation Selector Dropdown (populated from simulations array) */}
      {onSelectRun && (
        <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 shadow-sm">
          <History size={14} className="shrink-0 text-blue-600" />
          <select
            aria-label="Select historical simulation"
            value={selectedRunOption}
            onChange={(e) => onSelectRun(e.target.value)}
            className="max-w-[260px] bg-transparent font-semibold text-slate-700 outline-none"
          >
            <option value="latest">Latest — Auto Refresh</option>
            {dropdownItems.map((item) => (
              <option
                key={item.simulation_id || item.run_id}
                value={item.run_id}
              >
                {formatSimulationOptionLabel(item)}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Simulation ID & Batch Count Pill */}
      {(simulationId || activeRunId) && (
        <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs font-semibold text-slate-700 shadow-sm">
          {simulationId || activeRunId}
          {typeof batchCount === "number" && (
            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-slate-600">
              {batchCount} {batchCount === 1 ? "batch" : "batches"}
            </span>
          )}
        </span>
      )}

      {/* Connection Status Pill */}
      {error ? (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700">
          <WifiOff size={14} />
          {isStale ? "Connection Lost (Stale)" : "Offline"}
        </span>
      ) : (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-green-50 px-3 py-1.5 text-xs font-semibold text-green-700">
          <span className="h-2 w-2 rounded-full bg-green-500" />
          {selectedRunOption === "latest" &&
          (!latestRunId || latestRunId === activeRunId)
            ? "Live"
            : "Connected"}
        </span>
      )}

      {/* Last Successful Refresh Time */}
      <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-500 shadow-sm">
        <Clock size={13} className="text-slate-400" />
        {lastUpdated
          ? `Synced ${lastUpdated.toLocaleTimeString("en-IN", {
              timeZone: "Asia/Kolkata",
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
            })}`
          : "Syncing..."}
      </span>

      {onRefresh && (
        <button
          type="button"
          onClick={onRefresh}
          disabled={isRefreshing}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 shadow-sm transition hover:bg-slate-50 disabled:opacity-60"
        >
          <RefreshCw
            size={13}
            className={
              isRefreshing ? "animate-spin text-blue-600" : "text-slate-500"
            }
          />
          Refresh
        </button>
      )}
    </div>
  );
}

export function ConnectionErrorBanner({ error, isStale, onRetry }) {
  if (!error) return null;

  return (
    <div
      className={`flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
        isStale
          ? "border-amber-200 bg-amber-50 text-amber-800"
          : "border-red-200 bg-red-50 text-red-700"
      }`}
    >
      <div className="flex items-start gap-2.5 text-xs sm:text-sm">
        <WifiOff size={18} className="mt-0.5 shrink-0" />
        <div>
          <p className="font-semibold">
            {isStale
              ? "Temporary connection failure — showing last synced data (stale)"
              : "Unable to connect to QuadGuard backend"}
          </p>
          <p className="mt-0.5 opacity-90">{error}</p>
        </div>
      </div>

      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="w-fit rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-100"
        >
          Retry Sync
        </button>
      )}
    </div>
  );
}

export function InspectionMetricsBar({ counters, totalCount }) {
  const items = [
    {
      label: "Total Inspections",
      value: totalCount ?? counters?.totalRecords ?? 0,
      tone: "text-slate-800 bg-slate-50",
    },
    {
      label: "Processed",
      value: counters?.processedInspections ?? 0,
      tone: "text-blue-700 bg-blue-50",
    },
    {
      label: "Baseline",
      value: counters?.baselineInspections ?? 0,
      tone: "text-indigo-700 bg-indigo-50",
    },
    {
      label: "Rejected",
      value: counters?.rejectedInspections ?? 0,
      tone: "text-red-700 bg-red-50",
    },
    {
      label: "Not Inspected",
      value: counters?.skippedInspections ?? 0,
      tone: "text-amber-700 bg-amber-50",
    },
    {
      label: "Duplicates",
      value: counters?.duplicates ?? 0,
      tone: "text-slate-700 bg-slate-100",
    },
  ];

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-slate-800">
            Inspection Pipeline Breakdown
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Inspection summary across all batches
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {items.map((item) => (
          <div key={item.label} className={`rounded-xl px-4 py-3 ${item.tone}`}>
            <p className="text-xs font-medium opacity-80">{item.label}</p>
            <p className="mt-1 text-2xl font-bold">{item.value}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AiInspectionResultsCard({ inspections = [] }) {
  const aiItems = inspections.filter(
    (item) =>
      item.normalized_status === "processed" ||
      item.nova_valid !== null ||
      item.stage_seen ||
      item.change !== null
  );

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-800">
            AI Inspection Results
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Detected changes, confidence, construction stage and AI mode
          </p>
        </div>
        <div className="rounded-xl bg-blue-50 p-2.5 text-blue-600">
          <Sparkles size={20} />
        </div>
      </div>

      {aiItems.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center">
          <Sparkles size={28} className="mx-auto text-slate-300" />
          <p className="mt-3 text-sm font-semibold text-slate-600">
            No processed AI inspection results yet
          </p>
          <p className="mt-1 text-xs text-slate-400">
            AI comparison results will appear as captures are processed.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {aiItems.slice(0, 5).map((item) => {
            const explicitInvalid = item.nova_valid === false;
            return (
              <div
                key={item.record_id || item.capture_id}
                className="rounded-xl border border-slate-100 p-4 transition hover:bg-slate-50"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-blue-600">
                      #{item.global_seq ?? item.seq ?? "-"}
                    </span>
                    <span className="text-sm font-semibold text-slate-800">
                      {item.viewpoint_id?.toUpperCase() || item.capture_id}
                    </span>
                    <span className="text-xs text-slate-400">
                      {item.round_id?.toUpperCase() || "-"}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        explicitInvalid
                          ? "bg-red-50 text-red-700"
                          : "bg-green-50 text-green-700"
                      }`}
                    >
                      {explicitInvalid
                        ? "AI Invalid / Failed"
                        : item.nova_valid === true
                          ? "Nova Valid"
                          : "Processed"}
                    </span>

                    {item.ai_mode && (
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                        {item.ai_mode}
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-2.5 grid grid-cols-2 gap-2 text-xs text-slate-600 sm:grid-cols-3">
                  <div>
                    <span className="text-slate-400">Stage: </span>
                    <span className="font-medium text-slate-700">
                      {item.stage_seen || "N/A"}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400">Change: </span>
                    <span className="font-medium text-slate-700">
                      {item.change === true
                        ? "Detected"
                        : item.change === false
                          ? "None"
                          : String(item.change ?? "N/A")}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400">Confidence: </span>
                    <span className="font-medium text-slate-700">
                      {item.confidence !== null
                        ? `${Math.round(
                            item.confidence <= 1
                              ? item.confidence * 100
                              : item.confidence
                          )}%`
                        : "N/A"}
                    </span>
                  </div>
                </div>

                {item.reason && (
                  <p className="mt-2 text-xs leading-5 text-slate-600">
                    {item.reason}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function LidarMonitoringCard({ lidar }) {
  const summary = lidar?.summary || {};
  const readings = lidar?.latestByViewpoint || lidar?.items || [];

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-800">
            LiDAR Monitoring
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Sensor health, depth changes and movement detection
          </p>
        </div>
        <div className="rounded-xl bg-indigo-50 p-2.5 text-indigo-600">
          <Radar size={20} />
        </div>
      </div>

      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl bg-slate-50 p-3">
          <p className="text-[11px] text-slate-500">Avg Valid %</p>
          <p className="mt-1 text-lg font-bold text-slate-800">
            {summary.avgValidPct !== null && summary.avgValidPct !== undefined
              ? `${summary.avgValidPct}%`
              : "N/A"}
          </p>
        </div>
        <div className="rounded-xl bg-slate-50 p-3">
          <p className="text-[11px] text-slate-500">Movement Detected</p>
          <p className="mt-1 text-lg font-bold text-slate-800">
            {summary.movedCount ?? 0}
          </p>
        </div>
        <div className="rounded-xl bg-slate-50 p-3">
          <p className="text-[11px] text-slate-500">Sensor Faults</p>
          <p className="mt-1 text-lg font-bold text-slate-800">
            {summary.faultCount ?? 0}
          </p>
        </div>
        <div className="rounded-xl bg-slate-50 p-3">
          <p className="text-[11px] text-slate-500">Readings</p>
          <p className="mt-1 text-lg font-bold text-slate-800">
            {summary.totalReadings ?? 0}
          </p>
        </div>
      </div>

      {readings.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 py-8 text-center">
          <Radar size={28} className="mx-auto text-slate-300" />
          <p className="mt-3 text-sm font-semibold text-slate-600">
            No LiDAR telemetry available
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {readings.slice(0, 6).map((item) => {
            const healthy =
              item.lidar_status === "ok" || item.lidar_valid_pct !== null;
            return (
              <div
                key={item.record_id || item.capture_id || item.viewpoint_id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 px-4 py-3 text-xs"
              >
                <div>
                  <span className="font-semibold text-slate-800">
                    {item.viewpoint_id?.toUpperCase() || item.capture_id}
                  </span>
                  <span className="ml-2 text-slate-400">
                    Valid:{" "}
                    {item.lidar_valid_pct !== null
                      ? `${item.lidar_valid_pct}%`
                      : "N/A"}{" "}
                    · Depth Δ:{" "}
                    {item.lidar_depth_change_m !== null
                      ? `${item.lidar_depth_change_m}m`
                      : "N/A"}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 font-semibold ${
                      item.lidar_moved
                        ? "bg-amber-50 text-amber-700"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {item.lidar_moved === true
                      ? "Moved"
                      : item.lidar_moved === false
                        ? "Static"
                        : "Unknown"}
                  </span>

                  <span
                    className={`rounded-full px-2.5 py-0.5 font-semibold ${
                      healthy
                        ? "bg-green-50 text-green-700"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {item.lidar_status || "No Reading"}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function AlertsOverviewCard({ alerts = [] }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-800">
            Alerts & Notifications ({alerts.length})
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Generated alerts and phone delivery status (IST)
          </p>
        </div>
        <div className="rounded-xl bg-amber-50 p-2.5 text-amber-600">
          <BellRing size={20} />
        </div>
      </div>

      {alerts.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center">
          <CheckCircle2 size={28} className="mx-auto text-slate-300" />
          <p className="mt-3 text-sm font-semibold text-slate-600">
            No alerts in this simulation
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Unexpected changes and stalled work alerts will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {alerts.slice(0, 5).map((alert) => {
            const phoneTone =
              alert.phone_status === "sent"
                ? "bg-green-50 text-green-700"
                : alert.phone_status === "sent_late" ||
                    alert.phone_status === "queued"
                  ? "bg-amber-50 text-amber-700"
                  : "bg-red-50 text-red-700";
            const typeTone =
              alert.type === "unexpected_change"
                ? "bg-amber-50 text-amber-700"
                : "bg-blue-50 text-blue-700";
            const batchLabel = formatCompactBatchLabel(alert.batch_run_id);

            return (
              <div
                key={alert.alert_id}
                className="rounded-xl border border-slate-100 p-4 transition hover:bg-slate-50/70"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-slate-800">
                        {alert.title}
                      </p>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${typeTone}`}
                      >
                        {formatAlertTypeLabel(alert.type)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      {alert.message}
                    </p>
                  </div>

                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${phoneTone}`}
                  >
                    Phone: {formatPhoneStatusLabel(alert.phone_status)}
                  </span>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                  <span>
                    {alert.global_seq !== null
                      ? `Inspection #${alert.global_seq}`
                      : "Inspection"}
                    {batchLabel
                      ? ` · ${batchLabel}${alert.seq !== null ? ` #${alert.seq}` : ""}`
                      : ""}
                  </span>
                  <span className="inline-flex items-center gap-1 text-slate-500">
                    <Clock size={11} className="text-slate-400" />
                    {formatIstAlertTimestamp(alert.timestamp)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function InspectionHistorySection({
  inspections = [],
  totalCount,
  rounds = [],
  viewpoints = [],
}) {
  const [filters, setFilters] = useState({
    round: "",
    viewpoint: "",
    status: "",
    change: "",
    batch: "",
    page: 1,
    limit: 50,
  });
  const [selectedInspection, setSelectedInspection] = useState(null);

  const handleFilterChange = (key, value) => {
    setFilters((prev) => ({
      ...prev,
      [key]: key === "limit" ? Number(value) : value,
      page: 1,
    }));
  };

  const uniqueBatches = Array.from(
    new Set(inspections.map((i) => i.batch_run_id).filter(Boolean))
  );

  let filtered = inspections;
  if (filters.batch) {
    filtered = filtered.filter((i) => i.batch_run_id === filters.batch);
  }
  if (filters.round) {
    filtered = filtered.filter(
      (i) => String(i.round_id || "").toLowerCase() === filters.round.toLowerCase()
    );
  }
  if (filters.viewpoint) {
    filtered = filtered.filter(
      (i) =>
        String(i.viewpoint_id || "").toLowerCase() ===
        filters.viewpoint.toLowerCase()
    );
  }
  if (filters.status) {
    filtered = filtered.filter((i) => i.normalized_status === filters.status);
  }
  if (filters.change === "true") {
    filtered = filtered.filter(
      (i) =>
        i.change === true ||
        String(i.change || "").toLowerCase() === "changed"
    );
  } else if (filters.change === "false") {
    filtered = filtered.filter(
      (i) =>
        i.change === false ||
        String(i.change || "").toLowerCase() === "unchanged" ||
        i.change === null
    );
  }

  const filteredTotal = filtered.length;
  const effectiveLimit =
    filters.limit === 0 ? Math.max(1, filteredTotal) : filters.limit;
  const totalPages = Math.max(1, Math.ceil(filteredTotal / effectiveLimit));
  const safePage = Math.min(filters.page, totalPages);
  const offset = (safePage - 1) * effectiveLimit;
  const pageItems = filtered.slice(offset, offset + effectiveLimit);

  const statusBadge = (item) => {
    const s = item.normalized_status;
    if (s === "processed" && item.nova_valid !== false) {
      return "bg-green-50 text-green-700";
    }
    if (s === "processed" && item.nova_valid === false) {
      return "bg-amber-50 text-amber-700";
    }
    if (s === "baseline") return "bg-blue-50 text-blue-700";
    if (s === "rejected") return "bg-red-50 text-red-700";
    if (s === "duplicate") return "bg-purple-50 text-purple-700";
    return "bg-slate-100 text-slate-600";
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-col gap-4 border-b border-slate-100 p-6 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-800">
            Inspection History ({totalCount ?? inspections.length} total)
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            All inspections ordered from newest to oldest
          </p>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <Filter size={15} className="text-slate-400" />

          {uniqueBatches.length > 1 && (
            <select
              value={filters.batch}
              onChange={(e) => handleFilterChange("batch", e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 outline-none focus:border-blue-400"
            >
              <option value="">All Batches ({uniqueBatches.length})</option>
              {uniqueBatches.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          )}

          <select
            value={filters.round}
            onChange={(e) => handleFilterChange("round", e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 outline-none focus:border-blue-400"
          >
            <option value="">All Rounds</option>
            {rounds.map((r) => (
              <option key={r.round_id} value={r.round_id}>
                {r.round_id.toUpperCase()}
              </option>
            ))}
          </select>

          <select
            value={filters.viewpoint}
            onChange={(e) => handleFilterChange("viewpoint", e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 outline-none focus:border-blue-400"
          >
            <option value="">All Viewpoints</option>
            {viewpoints.map((vp) => (
              <option key={vp.viewpoint_id} value={vp.viewpoint_id}>
                {vp.viewpoint_id.toUpperCase()}
              </option>
            ))}
          </select>

          <select
            value={filters.status}
            onChange={(e) => handleFilterChange("status", e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 outline-none focus:border-blue-400"
          >
            <option value="">All Statuses</option>
            <option value="processed">Processed</option>
            <option value="baseline">Baseline</option>
            <option value="rejected">Rejected</option>
            <option value="not_inspected">Not Inspected</option>
            <option value="duplicate">Duplicate</option>
          </select>

          <select
            value={filters.change}
            onChange={(e) => handleFilterChange("change", e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 outline-none focus:border-blue-400"
          >
            <option value="">All Changes</option>
            <option value="true">Change Detected</option>
            <option value="false">No Change</option>
          </select>

          <select
            aria-label="Rows per page"
            value={filters.limit}
            onChange={(e) => handleFilterChange("limit", e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 outline-none focus:border-blue-400"
          >
            <option value={25}>25 / page</option>
            <option value={50}>50 / page</option>
            <option value={100}>100 / page</option>
            <option value={0}>Show All ({filteredTotal})</option>
          </select>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <th className="px-5 py-3.5">Global #</th>
              <th className="px-5 py-3.5">Batch / Seq</th>
              <th className="px-5 py-3.5">Capture ID</th>
              <th className="px-5 py-3.5">Round / VP</th>
              <th className="px-5 py-3.5">Stage</th>
              <th className="px-5 py-3.5">Outcome</th>
              <th className="px-5 py-3.5">Timestamp</th>
              <th className="px-5 py-3.5 text-right">Details</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100">
            {pageItems.length === 0 ? (
              <tr>
                <td
                  colSpan="8"
                  className="px-6 py-10 text-center text-sm text-slate-500"
                >
                  No inspection records match the selected filters.
                </td>
              </tr>
            ) : (
              pageItems.map((item) => (
                <tr
                  key={item.record_id || item.capture_id}
                  className="transition hover:bg-slate-50"
                >
                  <td className="px-5 py-4 text-xs font-bold text-slate-700">
                    {item.global_seq ?? item.seq ?? "-"}
                  </td>
                  <td className="px-5 py-4 font-mono text-[11px] text-slate-500">
                    {item.batch_run_id || "-"} #{item.seq ?? "-"}
                  </td>
                  <td className="px-5 py-4 font-mono text-xs font-semibold text-slate-800">
                    {item.capture_id}
                  </td>
                  <td className="px-5 py-4 text-xs text-slate-600">
                    {(item.round_id || "-").toUpperCase()} ·{" "}
                    {(item.viewpoint_id || "-").toUpperCase()}
                  </td>
                  <td className="px-5 py-4 text-xs text-slate-700">
                    {item.stage_seen || "-"}
                  </td>
                  <td className="px-5 py-4">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold capitalize ${statusBadge(
                        item
                      )}`}
                    >
                      {item.status}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-xs text-slate-500">
                    {formatTimestamp(item.timestamp)}
                  </td>
                  <td className="px-5 py-4 text-right">
                    <button
                      type="button"
                      onClick={() => setSelectedInspection(item)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-blue-600 hover:bg-blue-50"
                    >
                      <Eye size={13} />
                      View
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50 px-5 py-3.5 text-xs text-slate-500">
        <span>
          Page {safePage} of {totalPages} (Showing {pageItems.length} of{" "}
          {filteredTotal} records)
        </span>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() =>
              setFilters((prev) => ({ ...prev, page: Math.max(1, safePage - 1) }))
            }
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-600 disabled:opacity-40"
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
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-600 disabled:opacity-40"
          >
            Next
          </button>
        </div>
      </div>

      {/* Inspection Detail Modal */}
      {selectedInspection && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setSelectedInspection(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-800">
                  Inspection Detail (#
                  {selectedInspection.global_seq ??
                    selectedInspection.seq ??
                    "-"}
                  )
                </h3>
                <p className="mt-1 font-mono text-xs text-slate-500">
                  {selectedInspection.record_id || selectedInspection.capture_id}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedInspection(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X size={18} />
              </button>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-5 text-center">
                <CameraOff size={24} className="mx-auto text-slate-400" />
                <p className="mt-2 text-xs font-semibold text-slate-700">
                  Reference Photograph
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Unavailable — raw photographs are not stored in AWS.
                </p>
              </div>

              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-5 text-center">
                <CameraOff size={24} className="mx-auto text-slate-400" />
                <p className="mt-2 text-xs font-semibold text-slate-700">
                  Current Photograph
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Unavailable — raw photographs are not stored in AWS.
                </p>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 text-xs sm:grid-cols-3">
              <div>
                <span className="text-slate-400">Batch / Seq</span>
                <p className="mt-0.5 font-mono font-semibold text-slate-800">
                  {selectedInspection.batch_run_id || "-"} #
                  {selectedInspection.seq ?? "-"}
                </p>
              </div>
              <div>
                <span className="text-slate-400">Global Seq</span>
                <p className="mt-0.5 font-semibold text-slate-800">
                  {selectedInspection.global_seq ?? "-"}
                </p>
              </div>
              <div>
                <span className="text-slate-400">Status</span>
                <p className="mt-0.5 font-semibold text-slate-800">
                  {selectedInspection.status}
                </p>
              </div>
              <div>
                <span className="text-slate-400">AI Mode</span>
                <p className="mt-0.5 font-semibold text-slate-800">
                  {selectedInspection.ai_mode || "N/A"}
                </p>
              </div>
              <div>
                <span className="text-slate-400">Stage Seen</span>
                <p className="mt-0.5 font-semibold text-slate-800">
                  {selectedInspection.stage_seen || "N/A"}
                </p>
              </div>
              <div>
                <span className="text-slate-400">LiDAR Valid %</span>
                <p className="mt-0.5 font-semibold text-slate-800">
                  {selectedInspection.lidar_valid_pct !== null
                    ? `${selectedInspection.lidar_valid_pct}%`
                    : "N/A"}
                </p>
              </div>
              <div>
                <span className="text-slate-400">Depth Change</span>
                <p className="mt-0.5 font-semibold text-slate-800">
                  {selectedInspection.lidar_depth_change_m !== null
                    ? `${selectedInspection.lidar_depth_change_m}m`
                    : "N/A"}
                </p>
              </div>
              <div>
                <span className="text-slate-400">Change / Confidence</span>
                <p className="mt-0.5 font-semibold text-slate-800">
                  {String(selectedInspection.change ?? "N/A")} ·{" "}
                  {selectedInspection.confidence !== null
                    ? `${Math.round(selectedInspection.confidence * 100)}%`
                    : "N/A"}
                </p>
              </div>
            </div>

            {selectedInspection.flags?.length > 0 && (
              <div className="mt-4 rounded-xl border border-amber-100 bg-amber-50 p-3 text-xs text-amber-800">
                <span className="font-semibold">Flags: </span>
                {selectedInspection.flags.join(", ")}
              </div>
            )}

            {selectedInspection.reason && (
              <div className="mt-3 rounded-xl border border-slate-100 p-3 text-xs text-slate-600">
                <span className="font-semibold text-slate-800">Reason: </span>
                {selectedInspection.reason}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
