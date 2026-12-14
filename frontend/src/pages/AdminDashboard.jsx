import {
  TrendingUp,
  FileText,
  Bell,
  ArrowUpRight,
  Clock,
} from "lucide-react";
import { Link } from "react-router-dom";

import { useSimulation } from "../context/simulationStore";
import { formatTimestamp } from "../utils/format";
import {
  AlertsOverviewCard,
  ConnectionErrorBanner,
  LidarMonitoringCard,
  SyncStatusBadge,
} from "../components/CloudTelemetrySections";

// ---------------- ADMIN DASHBOARD ----------------

export default function AdminDashboard() {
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

  const counters = data?.counters || {};
  const progressSummary = data?.progressSummary || {};

  const actualProgress = Math.min(
    100,
    Math.max(0, Number(progressSummary?.actualPct || 0))
  );
  const plannedProgress = Number(progressSummary?.plannedPct || 0);
  const variance = Number(progressSummary?.variance || 0);

  const reportsList = data?.reports || [];
  const alertsCount = Number(counters?.activeAlerts || 0);
  const totalRecords = Number(data?.count ?? counters?.totalRecords ?? 0);

  const stats = [
    {
      title: "Site Progress",
      value:
        variance < 0
          ? `${Math.abs(variance)}%`
          : actualProgress >= 100
            ? `${actualProgress}%`
            : `${actualProgress}%`,
      valueColor: variance < 0 ? "text-red-600" : "text-green-600",
      description: `Actual ${actualProgress}% · Planned ${plannedProgress}% · Variance ${variance >= 0 ? `+${variance}` : variance}%`,
      icon: TrendingUp,
      iconBg: "bg-blue-50",
      iconColor: "text-blue-600",
    },
    {
      title: "Inspection Records",
      value: totalRecords,
      description: `${data?.batch_count ?? 1} batches · ${counters?.processedInspections ?? 0} processed · ${counters?.baselineInspections ?? 0} baseline`,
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
          selectedRunOption={selectedRunOption}
          onSelectRun={setSelectedRunOption}
          simulations={data?.simulations || []}
          runs={data?.runs || []}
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

                  <h2
                    className={`mt-3 text-2xl font-bold ${
                      item.valueColor || "text-slate-900"
                    }`}
                  >
                    {item.value}
                  </h2>
                </div>

                <div className={`rounded-xl p-3 ${item.iconBg}`}>
                  <Icon size={24} className={item.iconColor} />
                </div>
              </div>

              <p className="mt-4 text-xs text-slate-500">{item.description}</p>
              {item.title === "Site Progress" && (
                <Link
                  to="/site-progress"
                  className="mt-3 inline-flex text-xs font-semibold text-blue-600 hover:text-blue-800"
                >
                  View progress details
                </Link>
              )}
            </div>
          );
        })}
      </div>

      {/* SENSOR HEALTH */}
      <LidarMonitoringCard lidar={data?.lidar} />

      {/* ALERTS & RECENT REPORTS */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <AlertsOverviewCard alerts={data?.alerts || []} />

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Recent Reports
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                Round-wise inspection reports for{" "}
                {data?.simulation_id || data?.run_id || "simulation"}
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
                        {report.title || "AWS report without a title"}
                      </p>

                      <p className="mt-1 text-xs text-slate-500">
                        {report.summary || "No summary was provided by AWS."}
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
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
