import { useCallback, useState } from "react";
import {
  TrendingUp,
  FileText,
  Bell,
  CheckCircle2,
  Cloud,
  Wifi,
  Database,
  Activity,
  ArrowUpRight,
  Clock,
  AlertTriangle,
} from "lucide-react";
import { Link } from "react-router-dom";

import { quadguardApi } from "../services/api";
import { usePolling } from "../hooks/usePolling";
import { formatTimestamp } from "../utils/format";
import {
  AiInspectionResultsCard,
  AlertsOverviewCard,
  ConnectionErrorBanner,
  InspectionHistorySection,
  InspectionMetricsBar,
  LidarMonitoringCard,
  SyncStatusBadge,
} from "../components/CloudTelemetrySections";

// ---------------- PROGRESS CIRCLE ----------------

function ProgressCircle({ progress }) {
  const radius = 65;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (progress / 100) * circumference;

  return (
    <div className="relative mx-auto h-40 w-40">
      <svg viewBox="0 0 160 160" className="h-full w-full -rotate-90">
        <circle
          cx="80"
          cy="80"
          r={radius}
          fill="none"
          stroke="#E2E8F0"
          strokeWidth="12"
        />

        <circle
          cx="80"
          cy="80"
          r={radius}
          fill="none"
          stroke="#2563EB"
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-3xl font-bold text-slate-900">{progress}%</span>

        <span className="mt-1 text-xs text-slate-500">Completed</span>
      </div>
    </div>
  );
}

// ---------------- ADMIN DASHBOARD ----------------

export default function AdminDashboard() {
  const [filters, setFilters] = useState({
    round: "",
    viewpoint: "",
    status: "",
    change: "",
    page: 1,
    limit: 10,
  });

  const fetchAll = useCallback(
    async (signal) => {
      const [
        health,
        overview,
        progress,
        inspections,
        alerts,
        lidar,
        rounds,
        viewpoints,
        reports,
      ] = await Promise.all([
        quadguardApi.getHealth(signal),
        quadguardApi.getSiteOverview(signal),
        quadguardApi.getProgress(signal),
        quadguardApi.getInspections(filters, signal),
        quadguardApi.getAlerts({ limit: 10, page: 1 }, signal),
        quadguardApi.getLidar({ limit: 10, page: 1 }, signal),
        quadguardApi.getRounds(signal),
        quadguardApi.getViewpoints(signal),
        quadguardApi.getReports(signal),
      ]);

      return {
        health,
        overview,
        progress,
        inspections,
        alerts,
        lidar,
        rounds,
        viewpoints,
        reports,
      };
    },
    [filters]
  );

  const { data, loading, isRefreshing, error, isStale, lastUpdated, refresh } =
    usePolling(fetchAll, 5000, [filters]);

  const handleFilterChange = (key, value) => {
    setFilters((prev) => ({
      ...prev,
      [key]: value,
      page: 1,
    }));
  };

  const handlePageChange = (newPage) => {
    setFilters((prev) => ({ ...prev, page: newPage }));
  };

  // ---------------- LOADING ----------------

  if (loading && !data) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-blue-100 border-t-blue-600" />

          <p className="mt-4 text-sm text-slate-500">
            Loading Admin Dashboard...
          </p>
        </div>
      </div>
    );
  }

  // ---------------- INITIAL ERROR ----------------

  if (error && !data) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6">
        <h2 className="font-semibold text-red-700">Dashboard Loading Failed</h2>

        <p className="mt-2 text-sm text-red-600">{error}</p>

        <button
          onClick={refresh}
          className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
        >
          Retry
        </button>
      </div>
    );
  }

  // ---------------- BACKEND DATA ----------------

  const overview = data?.overview || {};
  const progressData = data?.progress || {};
  const counters = overview?.counters || {};
  const health = data?.health || {};

  const actualProgress = Math.min(
    100,
    Math.max(
      0,
      Number(
        progressData?.summary?.actualPct ??
          overview?.progress?.actualPct ??
          0
      )
    )
  );
  const plannedProgress = Number(
    progressData?.summary?.plannedPct ?? overview?.progress?.plannedPct ?? 0
  );
  const variance = Number(
    progressData?.summary?.variance ?? overview?.progress?.variance ?? 0
  );

  const reportsList = data?.reports?.items || [];
  const alertsCount = Number(counters?.activeAlerts ?? 0);
  const uniqueInspections = Number(counters?.totalUniqueInspections ?? 0);

  const stats = [
    {
      title: "Site Progress",
      value: `${actualProgress}%`,
      description: `Planned ${plannedProgress}% (Variance ${variance >= 0 ? `+${variance}` : variance}%)`,
      icon: TrendingUp,
      iconBg: "bg-blue-50",
      iconColor: "text-blue-600",
    },
    {
      title: "Unique Inspections",
      value: uniqueInspections,
      description: `${counters?.processedInspections ?? 0} processed · ${counters?.baselineInspections ?? 0} baseline`,
      icon: FileText,
      iconBg: "bg-purple-50",
      iconColor: "text-purple-600",
    },
    {
      title: "Active Alerts",
      value: String(alertsCount).padStart(2, "0"),
      description: "Alerts requiring attention",
      icon: Bell,
      iconBg: "bg-orange-50",
      iconColor: "text-orange-600",
    },
  ];

  const ddbConnected = Boolean(health?.dynamodb?.connected) && !error;
  const latestRound =
    overview?.site?.latest_round_id ?? overview?.site?.latest_round;

  const systemStatus = [
    {
      name: "Backend API",
      status: error ? "Connection Error" : "Connected",
      icon: Wifi,
      active: !error,
    },
    {
      name: "Cloud Processing",
      status: ddbConnected ? "AWS Lambda Active" : "Unavailable",
      icon: Cloud,
      active: ddbConnected,
    },
    {
      name: "Data Synchronization",
      status: ddbConnected
        ? `DynamoDB (${health?.region || "ap-southeast-2"})`
        : "DynamoDB Disconnected",
      icon: Database,
      active: ddbConnected,
    },
    {
      name: "Site Monitoring",
      status:
        ddbConnected && latestRound
          ? `Active · Round ${String(latestRound).toUpperCase()}`
          : ddbConnected
            ? "Awaiting Telemetry"
            : "Stale / Unavailable",
      icon: Activity,
      active: ddbConnected && Boolean(latestRound),
    },
  ];

  // ---------------- UI ----------------

  return (
    <div className="space-y-6">
      {/* PAGE INTRODUCTION */}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Site Overview</h1>

          <p className="mt-1 text-sm text-slate-500">
            Overview of construction progress and AWS monitoring status
          </p>
        </div>

        <SyncStatusBadge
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

      {/* KPI CARDS */}

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {stats.map((item) => {
          const Icon = item.icon;

          return (
            <div
              key={item.title}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-slate-500">
                    {item.title}
                  </p>

                  <h2 className="mt-3 text-3xl font-bold text-slate-900">
                    {item.value}
                  </h2>
                </div>

                <div className={`rounded-xl p-3 ${item.iconBg}`}>
                  <Icon size={24} className={item.iconColor} />
                </div>
              </div>

              <p className="mt-4 text-xs text-slate-500">{item.description}</p>
            </div>
          );
        })}
      </div>

      {/* INSPECTION COUNTERS */}

      <InspectionMetricsBar counters={counters} />

      {/* PROGRESS AND SYSTEM OVERVIEW */}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* SITE PROGRESS */}

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Overall Site Progress
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                Actual vs planned construction completion
              </p>
            </div>

            <TrendingUp className="text-blue-600" size={22} />
          </div>

          <div className="py-4">
            <ProgressCircle progress={actualProgress} />
          </div>

          <div className="mt-5 grid grid-cols-3 gap-3">
            <div className="rounded-xl bg-blue-50 p-4">
              <p className="text-xs text-slate-500">Actual</p>

              <p className="mt-1 text-xl font-bold text-blue-700">
                {actualProgress}%
              </p>
            </div>

            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs text-slate-500">Planned</p>

              <p className="mt-1 text-xl font-bold text-slate-700">
                {plannedProgress}%
              </p>
            </div>

            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs text-slate-500">Variance</p>

              <p
                className={`mt-1 text-xl font-bold ${
                  variance < 0 ? "text-amber-700" : "text-green-700"
                }`}
              >
                {variance >= 0 ? `+${variance}%` : `${variance}%`}
              </p>
            </div>
          </div>

          <Link
            to="/site-progress"
            className="mt-5 flex items-center justify-between text-sm font-semibold text-blue-600 hover:text-blue-800"
          >
            View Site Progress
            <ArrowUpRight size={17} />
          </Link>
        </div>

        {/* SYSTEM OVERVIEW */}

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-5">
            <h2 className="text-lg font-bold text-slate-900">
              System Overview
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Current AWS cloud & backend operational status
            </p>
          </div>

          <div className="space-y-4">
            {systemStatus.map((item) => {
              const Icon = item.icon;

              return (
                <div
                  key={item.name}
                  className="flex items-center justify-between border-b border-slate-100 pb-4 last:border-0 last:pb-0"
                >
                  <div className="flex items-center gap-3">
                    <div className="rounded-xl bg-blue-50 p-3">
                      <Icon size={20} className="text-blue-600" />
                    </div>

                    <span className="text-sm font-medium text-slate-700">
                      {item.name}
                    </span>
                  </div>

                  <span
                    className={`flex items-center gap-2 rounded-full px-3 py-2 text-xs font-semibold ${
                      item.active
                        ? "bg-green-50 text-green-700"
                        : "bg-amber-50 text-amber-700"
                    }`}
                  >
                    {item.active ? (
                      <CheckCircle2 size={14} />
                    ) : (
                      <AlertTriangle size={14} />
                    )}

                    {item.status}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* AI RESULTS & LIDAR TELEMETRY */}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <AiInspectionResultsCard inspections={data?.inspections?.items || []} />
        <LidarMonitoringCard lidar={data?.lidar} />
      </div>

      {/* ALERTS & RECENT REPORTS */}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <AlertsOverviewCard alerts={data?.alerts?.items || []} />

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Recent Reports
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                Round-wise AWS inspection reports
              </p>
            </div>

            <Link
              to="/reports"
              className="flex items-center gap-1 text-sm font-semibold text-blue-600 hover:text-blue-800"
            >
              View All
              <ArrowUpRight size={16} />
            </Link>
          </div>

          <div className="space-y-3">
            {reportsList.length > 0 ? (
              reportsList.slice(0, 5).map((report) => (
                <div
                  key={report.id}
                  className="flex flex-col justify-between gap-3 rounded-xl bg-slate-50 p-4 transition hover:bg-slate-100 sm:flex-row sm:items-center"
                >
                  <div className="flex items-center gap-3">
                    <div className="rounded-xl border border-slate-200 bg-white p-3">
                      <FileText size={20} className="text-blue-600" />
                    </div>

                    <div>
                      <p className="text-sm font-semibold text-slate-800">
                        {report.title || "Construction Site Report"}
                      </p>

                      <p className="mt-1 text-xs text-slate-500">
                        {report.summary || `Report ID: ${report.id}`}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <Clock size={14} />
                    {formatTimestamp(report.createdAt)}
                  </div>
                </div>
              ))
            ) : (
              <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center">
                <FileText size={30} className="mx-auto text-slate-300" />

                <p className="mt-3 text-sm font-semibold text-slate-600">
                  No reports available
                </p>

                <p className="mt-1 text-xs text-slate-400">
                  Reports will appear here once rounds are recorded.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* INSPECTION HISTORY */}

      <InspectionHistorySection
        inspectionsData={data?.inspections}
        filters={filters}
        onFilterChange={handleFilterChange}
        onPageChange={handlePageChange}
        rounds={data?.rounds?.items || []}
        viewpoints={data?.viewpoints?.items || []}
      />
    </div>
  );
}
