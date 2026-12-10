import { useCallback } from "react";
import {
  Building2,
  CheckCircle2,
  Clock3,
  CalendarDays,
  TrendingUp,
  Layers,
} from "lucide-react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { quadguardApi } from "../services/api";
import { usePolling } from "../hooks/usePolling";
import { formatTimestamp } from "../utils/format";
import {
  ConnectionErrorBanner,
  SyncStatusBadge,
} from "../components/CloudTelemetrySections";

const SiteProgress = () => {
  const fetchProgressData = useCallback(async (signal) => {
    const [progress, history, rounds] = await Promise.all([
      quadguardApi.getProgress(signal),
      quadguardApi.getProgressHistory(signal),
      quadguardApi.getRounds(signal),
    ]);

    return { progress, history, rounds };
  }, []);

  const { data, loading, isRefreshing, error, isStale, lastUpdated, refresh } =
    usePolling(fetchProgressData, 5000);

  if (loading && !data) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center bg-slate-50">
        <div className="text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-blue-100 border-t-blue-600" />
          <p className="mt-4 text-sm text-slate-500">
            Loading site progress from AWS...
          </p>
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="m-6 rounded-xl border border-red-200 bg-red-50 p-6">
        <h2 className="font-semibold text-red-700">
          Site Progress Loading Failed
        </h2>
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

  const summary = data?.progress?.summary || {};
  const tasks = data?.progress?.tasks || [];
  const historyRounds = data?.history?.rounds || [];
  const rounds = data?.rounds?.items || [];

  const actualPct = Math.min(
    100,
    Math.max(0, Number(summary.actualPct || 0))
  );
  const plannedPct = Math.min(
    100,
    Math.max(0, Number(summary.plannedPct || 0))
  );
  const variance = Number(summary.variance || 0);

  const chartData = historyRounds.map((r) => ({
    round: String(r.round_id || "").toUpperCase(),
    actual: r.actual_pct ?? 0,
    planned: r.planned_pct ?? 0,
  }));

  const statusLabel =
    actualPct >= 100
      ? "Completed"
      : variance < 0
        ? "Behind Schedule"
        : actualPct > 0
          ? "On Track"
          : "Awaiting Data";

  return (
    <div className="min-h-screen bg-slate-50 p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        {/* Page Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-800">Site Progress</h1>
            <p className="mt-1 text-sm text-slate-500">
              Actual vs planned construction progress, verified stages and
              round-wise trends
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

        {/* Overall Construction Progress */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-6 flex items-center gap-3">
            <div className="rounded-xl bg-blue-50 p-3">
              <Building2 className="h-6 w-6 text-blue-600" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-slate-800">
                Overall Construction Progress
              </h2>
              <p className="text-sm text-slate-500">
                Current completion status from AWS site state
              </p>
            </div>
          </div>

          <div className="flex flex-col items-center gap-8 py-4 sm:flex-row sm:justify-around">
            {/* Circular Progress */}
            <div
              className="relative flex h-48 w-48 items-center justify-center rounded-full"
              style={{
                background: `conic-gradient(#2563eb ${actualPct * 3.6}deg, #e2e8f0 0deg)`,
              }}
            >
              <div className="flex h-40 w-40 flex-col items-center justify-center rounded-full bg-white">
                <span className="text-4xl font-bold text-blue-600">
                  {actualPct}%
                </span>
                <span className="mt-1 text-sm text-slate-500">Actual</span>
              </div>
            </div>

            <div className="w-full max-w-sm space-y-5">
              <div>
                <span className="text-sm text-slate-500">
                  Construction Status
                </span>
                <div className="mt-2">
                  <span
                    className={`rounded-full px-4 py-2 text-sm font-medium ${
                      variance < 0
                        ? "bg-amber-50 text-amber-700"
                        : "bg-blue-50 text-blue-700"
                    }`}
                  >
                    {statusLabel}
                  </span>
                </div>
              </div>

              <div>
                <div className="mb-2 flex justify-between text-sm">
                  <span className="font-medium text-slate-600">
                    Actual vs Planned ({plannedPct}%)
                  </span>
                  <span className="font-semibold text-blue-600">
                    {actualPct}%
                  </span>
                </div>
                <div className="h-3 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-blue-600"
                    style={{ width: `${actualPct}%` }}
                  />
                </div>
              </div>

              <p className="text-sm leading-6 text-slate-500">
                Actual completion is {actualPct}% compared to {plannedPct}%
                planned (schedule variance:{" "}
                <span className="font-semibold text-slate-700">
                  {variance >= 0 ? `+${variance}%` : `${variance}%`}
                </span>
                ).
              </p>
            </div>
          </div>
        </section>

        {/* Progress Summary */}
        <section>
          <h2 className="mb-4 text-lg font-semibold text-slate-800">
            Progress Summary
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <div className="rounded-xl bg-green-50 p-3">
                  <CheckCircle2 className="h-6 w-6 text-green-600" />
                </div>
                <TrendingUp className="h-5 w-5 text-green-500" />
              </div>
              <p className="mt-4 text-sm text-slate-500">Actual Progress</p>
              <h3 className="mt-1 text-3xl font-bold text-slate-800">
                {actualPct}%
              </h3>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <div className="rounded-xl bg-blue-50 p-3">
                  <CalendarDays className="h-6 w-6 text-blue-600" />
                </div>
                <span className="text-sm font-medium text-blue-600">
                  Target
                </span>
              </div>
              <p className="mt-4 text-sm text-slate-500">Planned Progress</p>
              <h3 className="mt-1 text-3xl font-bold text-slate-800">
                {plannedPct}%
              </h3>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <div className="rounded-xl bg-orange-50 p-3">
                  <Clock3 className="h-6 w-6 text-orange-600" />
                </div>
                <span
                  className={`text-sm font-medium ${
                    variance < 0 ? "text-amber-600" : "text-green-600"
                  }`}
                >
                  {variance >= 0 ? "On / Ahead" : "Behind"}
                </span>
              </div>
              <p className="mt-4 text-sm text-slate-500">Schedule Variance</p>
              <h3 className="mt-1 text-3xl font-bold text-slate-800">
                {variance >= 0 ? `+${variance}%` : `${variance}%`}
              </h3>
            </div>
          </div>
        </section>

        {/* Task Breakdown & Verified Stages */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-6 flex items-center gap-3">
            <div className="rounded-xl bg-indigo-50 p-3">
              <Layers className="h-6 w-6 text-indigo-600" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-slate-800">
                Task Progress & Verified Stages
              </h2>
              <p className="text-sm text-slate-500">
                Wall-by-wall actual vs planned completion and verified stages
              </p>
            </div>
          </div>

          {tasks.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-sm text-slate-500">
              No construction task records found in AWS DynamoDB.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {tasks.map((task) => {
                const verifiedList = Array.isArray(task.verified)
                  ? task.verified
                  : task.verified && typeof task.verified === "object"
                    ? Object.entries(task.verified)
                        .filter(([, val]) => Boolean(val))
                        .map(([k]) => k)
                    : [];

                return (
                  <div
                    key={task.task_id}
                    className="rounded-xl border border-slate-200 p-5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-semibold text-slate-800">
                        {task.name}
                      </h3>
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-medium capitalize ${
                          task.variance < 0
                            ? "bg-amber-50 text-amber-700"
                            : "bg-green-50 text-green-700"
                        }`}
                      >
                        {task.status || "tracked"}
                      </span>
                    </div>

                    <div className="mt-4 flex items-baseline gap-4">
                      <div>
                        <p className="text-3xl font-bold text-slate-800">
                          {task.actual_pct}%
                        </p>
                        <p className="text-xs text-slate-500">
                          Actual (Planned: {task.planned_pct}%)
                        </p>
                      </div>
                      <span
                        className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                          task.variance < 0
                            ? "bg-amber-50 text-amber-700"
                            : "bg-green-50 text-green-700"
                        }`}
                      >
                        Variance:{" "}
                        {task.variance >= 0
                          ? `+${task.variance}%`
                          : `${task.variance}%`}
                      </span>
                    </div>

                    <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-blue-600"
                        style={{
                          width: `${Math.min(100, Math.max(0, task.actual_pct))}%`,
                        }}
                      />
                    </div>

                    {task.stages?.length > 0 && (
                      <div className="mt-4">
                        <p className="mb-2 text-xs font-semibold text-slate-600">
                          Construction Stages
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {task.stages.map((stage, idx) => {
                            const stageName = Array.isArray(stage)
                              ? String(stage[0] || `Stage ${idx + 1}`)
                              : typeof stage === "string"
                                ? stage
                                : stage?.name || stage?.id || `Stage ${idx + 1}`;
                            const stageWeight =
                              Array.isArray(stage) && typeof stage[1] === "number"
                                ? ` (${Math.round(stage[1] * 100)}%)`
                                : "";
                            const isVerified = verifiedList.includes(stageName);
                            return (
                              <span
                                key={stageName}
                                className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                                  isVerified
                                    ? "bg-green-50 text-green-700"
                                    : "bg-slate-100 text-slate-600"
                                }`}
                              >
                                {isVerified ? "✓ " : ""}
                                {stageName.replace(/_/g, " ")}
                                {stageWeight}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {(task.planned_start || task.planned_finish) && (
                      <p className="mt-3 text-xs text-slate-400">
                        Schedule: {task.planned_start || "-"} to{" "}
                        {task.planned_finish || "-"}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Round-Wise Progress Graph */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-6 flex items-center gap-3">
            <div className="rounded-xl bg-blue-50 p-3">
              <TrendingUp className="h-6 w-6 text-blue-600" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-slate-800">
                Round-Wise Progress Graph
              </h2>
              <p className="text-sm text-slate-500">
                Actual vs planned completion across inspection rounds
              </p>
            </div>
          </div>

          {chartData.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-sm text-slate-500">
              No round history available to chart yet.
            </div>
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="round" stroke="#64748b" fontSize={12} />
                  <YAxis
                    domain={[0, 100]}
                    stroke="#64748b"
                    fontSize={12}
                    unit="%"
                  />
                  <Tooltip />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="actual"
                    name="Actual %"
                    stroke="#2563eb"
                    strokeWidth={3}
                    dot={{ r: 4 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="planned"
                    name="Planned %"
                    stroke="#94a3b8"
                    strokeWidth={2}
                    strokeDasharray="5 5"
                    dot={{ r: 3 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* Round-Wise Timeline */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-6 flex items-center gap-3">
            <div className="rounded-xl bg-purple-50 p-3">
              <CalendarDays className="h-6 w-6 text-purple-600" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-slate-800">
                Round-Wise Inspection Timeline
              </h2>
              <p className="text-sm text-slate-500">
                Recorded inspection rounds from AWS site state
              </p>
            </div>
          </div>

          {rounds.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-sm text-slate-500">
              No inspection rounds recorded yet.
            </div>
          ) : (
            <div className="relative ml-3 space-y-6 border-l-2 border-slate-200 pl-7">
              {rounds.map((round) => (
                <div key={round.round_id} className="relative">
                  <span className="absolute -left-[35px] top-1 h-4 w-4 rounded-full border-4 border-blue-100 bg-blue-600" />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-800">
                      Round {String(round.round_id).toUpperCase()}
                    </p>
                    <span className="text-xs text-slate-400">
                      {formatTimestamp(round.date)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Alerts linked: {round.alert_ids?.length || 0}
                    {round.counters?.total !== undefined
                      ? ` · Captures: ${round.counters.total}`
                      : ""}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export default SiteProgress;
