import { Link } from "react-router-dom";
import {
  TrendingUp,
  FileText,
  AlertTriangle,
  ArrowUpRight,
  ArrowRight,
  Camera,
  MapPin,
} from "lucide-react";

import { useSimulation } from "../context/simulationStore";
import { formatTimestamp } from "../utils/format";
import {
  AlertsOverviewCard,
  ConnectionErrorBanner,
  LidarMonitoringCard,
  SyncStatusBadge,
} from "../components/CloudTelemetrySections";

const ProjectManagerDashboard = () => {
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
      <div className="flex min-h-[60vh] items-center justify-center bg-[#f7f9fc]">
        <div className="text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-blue-100 border-t-blue-600" />
          <p className="mt-4 text-sm font-medium text-slate-500">
            Loading dashboard data...
          </p>
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="m-6 rounded-xl border border-red-200 bg-red-50 p-5">
        <p className="font-semibold text-red-700">
          Dashboard could not be loaded
        </p>
        <p className="mt-2 text-sm text-red-600">{error}</p>

        <button
          onClick={refresh}
          className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
        >
          Retry
        </button>
      </div>
    );
  }

  const progressSummary = data?.progressSummary || {};
  const counters = data?.counters || {};
  const viewpoints = data?.viewpoints || [];
  const reports = data?.reports || [];

  const progress = Math.min(
    100,
    Math.max(0, Number(progressSummary?.actualPct || 0))
  );
  const plannedPct = Number(progressSummary?.plannedPct || 0);
  const variance = Number(progressSummary?.variance || 0);

  const alertsCount = Number(counters?.activeAlerts || 0);
  const totalRecords = Number(data?.count ?? counters?.totalRecords ?? 0);

  return (
    <div className="min-h-screen w-full space-y-6 bg-[#f7f9fc] p-4 sm:p-6 lg:p-8">
      {/* HEADER */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">
            Project Manager Dashboard
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            Monitor progress, inspections, LiDAR, viewpoints and alerts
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
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {/* SITE PROGRESS */}
        <Link
          to="/site-progress"
          className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-md"
        >
          <div className="flex items-start justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">
                Site Progress
              </p>

              <h2
                className={`mt-3 text-2xl font-bold ${
                  variance < 0 ? "text-red-600" : "text-green-600"
                }`}
              >
                {variance < 0
                  ? `${Math.abs(variance)}%`
                  : progress >= 100
                    ? `${progress}%`
                    : `${progress}%`}
              </h2>

              <p className="mt-2 text-xs text-slate-500">
                Actual {progress}% · Planned {plannedPct}% · Variance{" "}
                {variance >= 0 ? `+${variance}%` : `${variance}%`}
              </p>
            </div>

            <div className="rounded-xl bg-blue-50 p-3 text-blue-600">
              <TrendingUp size={23} />
            </div>
          </div>

          <div className="mt-5 flex items-center justify-between">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-blue-600 transition-all"
                style={{ width: `${progress}%` }}
              />
            </div>

            <ArrowUpRight size={18} className="ml-3 text-slate-400" />
          </div>
        </Link>

        {/* INSPECTION RECORDS */}
        <Link
          to="/reports"
          className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-md"
        >
          <div className="flex items-start justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">
                Inspection Records
              </p>

              <h2 className="mt-3 text-3xl font-bold text-slate-800">
                {totalRecords}
              </h2>

              <p className="mt-2 text-xs text-slate-500">
                {data?.batch_count ?? 1} batches ·{" "}
                {counters?.processedInspections ?? 0} processed ·{" "}
                {reports.length} reports
              </p>
            </div>

            <div className="rounded-xl bg-indigo-50 p-3 text-indigo-600">
              <FileText size={23} />
            </div>
          </div>

          <div className="mt-5 flex items-center justify-between">
            <span className="text-xs font-medium text-indigo-600">
              View reports
            </span>

            <ArrowUpRight size={18} className="text-slate-400" />
          </div>
        </Link>

        {/* ALERTS */}
        <Link
          to="/alerts"
          className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-md"
        >
          <div className="flex items-start justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">
                Active Alerts
              </p>

              <h2 className="mt-3 text-3xl font-bold text-slate-800">
                {String(alertsCount).padStart(2, "0")}
              </h2>

              <p className="mt-2 text-xs text-slate-500">
                Site issues requiring attention
              </p>
            </div>

            <div className="rounded-xl bg-amber-50 p-3 text-amber-600">
              <AlertTriangle size={23} />
            </div>
          </div>

          <div className="mt-5 flex items-center justify-between">
            <span className="text-xs font-medium text-amber-600">
              Review alerts
            </span>

            <ArrowUpRight size={18} className="text-slate-400" />
          </div>
        </Link>
      </div>

      {/* MAIN CONTENT */}
      <div className="grid grid-cols-1 gap-6">
        {/* VIEWPOINT MONITORING */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-6 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-800">
                Viewpoint Monitoring
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                Viewpoints tracked in {data?.simulation_id || data?.run_id || "simulation"}
              </p>
            </div>

            <Link
              to="/site-mapping"
              className="flex items-center gap-1 text-xs font-semibold text-blue-600"
            >
              Site Map
              <ArrowRight size={15} />
            </Link>
          </div>

          <div className="space-y-3">
            {viewpoints.length > 0 ? (
              viewpoints.slice(0, 4).map((vp) => (
                <div
                  key={vp.viewpoint_id}
                  className="flex items-start gap-4 rounded-xl border border-slate-100 p-4 transition hover:border-blue-100 hover:bg-blue-50/30"
                >
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                    <Camera size={20} />
                  </div>

                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-semibold text-slate-800">
                      {vp.name}
                    </h3>

                    <p className="mt-1 text-xs leading-5 text-slate-500">
                      Highest verified stage:{" "}
                      <span className="font-medium text-slate-700">
                        {vp.highest_verified_stage || "Baseline / None"}
                      </span>
                    </p>

                    <div className="mt-2 flex items-center gap-1.5 text-xs text-slate-400">
                      <MapPin size={13} />
                      {vp.last_inspection?.timestamp
                        ? `Last inspected ${formatTimestamp(
                            vp.last_inspection.timestamp
                          )}`
                        : `${vp.inspection_history?.length || 0} recorded inspections`}
                    </div>
                  </div>

                  <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-semibold capitalize text-blue-700">
                    {vp.last_inspection?.status || "tracked"}
                  </span>
                </div>
              ))
            ) : (
              <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center">
                <Camera className="mx-auto text-slate-300" size={30} />

                <p className="mt-3 text-sm font-semibold text-slate-600">
                  No inspection viewpoints available
                </p>

                <p className="mt-1 text-xs text-slate-400">
                  Viewpoint summaries will appear as inspections arrive.
                </p>
              </div>
            )}
          </div>

        </div>
      </div>

      {/* SENSOR HEALTH */}
      <LidarMonitoringCard lidar={data?.lidar} />

      {/* ALERTS & RECENT REPORTS */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <AlertsOverviewCard alerts={data?.alerts || []} />

        {/* RECENT REPORTS */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-800">
                Recent Reports
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                Round-wise inspection reports for{" "}
                {data?.simulation_id || data?.run_id || "simulation"}
              </p>
            </div>

            <Link
              to="/reports"
              className="flex items-center gap-1 text-xs font-semibold text-blue-600"
            >
              View All
              <ArrowRight size={15} />
            </Link>
          </div>

          <div className="space-y-3">
            {reports.length > 0 ? (
              reports.slice(0, 5).map((report) => (
                <div
                  key={report.id}
                  className="flex items-center gap-3 rounded-xl border border-slate-100 p-4"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                    <FileText size={19} />
                  </div>

                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-sm font-semibold text-slate-800">
                      {report.title || "AWS report without a title"}
                    </h3>

                    <p className="mt-1 text-xs text-slate-500">
                      {formatTimestamp(report.createdAt)}
                    </p>
                  </div>

                  <span className="rounded-full bg-green-50 px-2.5 py-1 text-[10px] font-semibold text-green-700">
                    Ready
                  </span>
                </div>
              ))
            ) : (
              <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center">
                <FileText className="mx-auto text-slate-300" size={30} />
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
};

export default ProjectManagerDashboard;
