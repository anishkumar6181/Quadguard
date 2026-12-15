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

import { useSimulation } from "../context/simulationStore";
import { formatTimestamp } from "../utils/format";
import {
  ConnectionErrorBanner,
  SyncStatusBadge,
} from "../components/CloudTelemetrySections";

const SiteProgress = () => {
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

  const summary = data?.progressSummary || {};
  const activities = data?.activities || [];
  const rounds = data?.rounds || [];
  const batchComparisons = data?.batchComparisons || [];

  const actualPct = Math.min(
    100,
    Math.max(0, Number(summary.actualPct || 0))
  );
  const plannedPct = Math.min(
    100,
    Math.max(0, Number(summary.plannedPct || 0))
  );
  const variance = Number(summary.variance || 0);

  const chartData = rounds.map((r) => ({
    round: String(r.round_id || "").toUpperCase(),
    actual: r.actual_pct ?? 0,
    planned: r.planned_pct ?? 0,
  }));

  const statusLabel =
    actualPct >= 100
      ? "Completed"
      : variance < 0
        ? `${Math.abs(variance)}% Behind Schedule`
        : actualPct > 0
          ? "On / Ahead"
          : "Awaiting Data";
  const statusIsNegative = variance < 0;
  const statusIsPositive = variance >= 0 && actualPct > 0;

  return (
    <div className="min-h-screen bg-slate-50 p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        {/* Page Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-800">Site Progress</h1>
            <p className="mt-1 text-sm text-slate-500">
              Latest batch progress, batch-by-batch comparisons and round-wise
              trends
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

        {/* Overall Construction Progress (from progress = latest batch) */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-6 flex items-center gap-3">
            <div className="rounded-xl bg-blue-50 p-3">
              <Building2 className="h-6 w-6 text-blue-600" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-slate-800">
                Overall Construction Progress (Latest Batch)
              </h2>
              <p className="text-sm text-slate-500">
                Simulation {data?.simulation_id || data?.run_id || "-"} ·{" "}
                {data?.batch_count ?? 1} batch(es)
              </p>
            </div>
          </div>

          <div className="flex flex-col items-center gap-8 py-4 sm:flex-row sm:justify-around">
            {/* Circular Progress */}
            <div
              className="relative flex h-48 w-48 items-center justify-center rounded-full"
              style={{
                background: statusIsNegative
                  ? `conic-gradient(
                      #2563eb 0deg ${actualPct * 3.6}deg,
                      #dc2626 ${actualPct * 3.6}deg ${plannedPct * 3.6}deg,
                      #e2e8f0 ${plannedPct * 3.6}deg 360deg
                    )`
                  : `conic-gradient(#2563eb ${actualPct * 3.6}deg, #e2e8f0 0deg)`,
              }}
            >
              <div className="flex h-40 w-40 flex-col items-center justify-center rounded-full bg-white">
                <span
                  className={`text-4xl font-bold ${
                    statusIsNegative
                      ? "text-red-600"
                      : statusIsPositive
                        ? "text-green-600"
                        : "text-slate-600"
                  }`}
                >
                  {statusIsNegative
                    ? `${Math.abs(variance)}%`
                    : `${actualPct}%`}
                </span>
                <span className="mt-1 text-xs text-slate-500">
                  Actual {actualPct}% · Planned {plannedPct}%
                </span>
              </div>
            </div>

            <div className="w-full max-w-sm space-y-5">
              <div>
                <span className="text-sm text-slate-500">
                  Construction Status
                </span>
                <div className="mt-2">
                  <span
                    className={`rounded-full px-4 py-2 text-sm font-bold ${
                      statusIsNegative
                        ? "bg-red-50 text-red-600"
                        : statusIsPositive
                          ? "bg-green-50 text-green-600"
                          : "bg-slate-100 text-slate-600"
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
                  <span
                    className={`text-lg font-bold ${
                      statusIsNegative ? "text-green-600" : "text-blue-600"
                    }`}
                  >
                    {statusIsNegative ? "100%" : `${actualPct}%`}
                  </span>
                </div>
                <div className="h-3 overflow-hidden rounded-full bg-slate-100">
                  {statusIsNegative ? (
                    <div className="relative h-full">
                      <div
                        className="absolute left-0 h-full rounded-l-full bg-blue-600"
                        style={{ width: `${actualPct}%` }}
                      />
                      <div
                        className="absolute h-full bg-red-600"
                        style={{
                          left: `${actualPct}%`,
                          width: `${Math.min(
                            100 - actualPct,
                            Math.abs(variance)
                          )}%`,
                        }}
                      />
                    </div>
                  ) : (
                    <div
                      className="h-full rounded-full bg-blue-600"
                      style={{ width: `${actualPct}%` }}
                    />
                  )}
                </div>
              </div>

              <p className="text-sm leading-6 text-slate-500">
                Actual completion is {actualPct}% compared to {plannedPct}%
                planned (schedule variance:{" "}
                <span
                  className={`font-semibold ${
                    variance < 0 ? "text-red-600" : "text-green-600"
                  }`}
                >
                  {variance >= 0 ? `+${variance}` : variance} percentage points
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

        {/* Construction Activity Breakdown (Latest Batch) */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-6 flex items-center gap-3">
            <div className="rounded-xl bg-indigo-50 p-3">
              <Layers className="h-6 w-6 text-indigo-600" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-slate-800">
                Construction Activities
              </h2>
              <p className="text-sm text-slate-500">
                Actual progress, planned progress and variance per activity
              </p>
            </div>
          </div>

          {activities.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-sm text-slate-500">
              No construction activity progress recorded in this simulation.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {activities.map((task) => (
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
                        ? `+${task.variance} pp`
                        : `${task.variance} pp`}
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
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Individual Batch Progress Comparisons (from batch_progress) */}
        {batchComparisons.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-6 flex items-center gap-3">
              <div className="rounded-xl bg-blue-50 p-3">
                <Layers className="h-6 w-6 text-blue-600" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-slate-800">
                  Individual Batch Comparisons ({batchComparisons.length}{" "}
                  batches)
                </h2>
                <p className="text-sm text-slate-500">
                  Progress breakdown across each batch run in{" "}
                  {data?.simulation_id || "this simulation"}
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3">Batch</th>
                    <th className="px-4 py-3">Batch Run ID</th>
                    <th className="px-4 py-3">Actual %</th>
                    <th className="px-4 py-3">Planned %</th>
                    <th className="px-4 py-3">Variance</th>
                    <th className="px-4 py-3">Activities</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {batchComparisons.map((batch) => (
                    <tr
                      key={batch.batch_run_id}
                      className="transition hover:bg-slate-50"
                    >
                      <td className="px-4 py-3.5 text-xs font-bold text-slate-700">
                        Batch {batch.batch_index}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-slate-700">
                        {batch.batch_run_id}
                      </td>
                      <td className="px-4 py-3.5 text-xs font-semibold text-blue-700">
                        {batch.summary.actualPct}%
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600">
                        {batch.summary.plannedPct}%
                      </td>
                      <td className="px-4 py-3.5 text-xs font-semibold">
                        <span
                          className={
                            batch.summary.variance < 0
                              ? "text-amber-700"
                              : "text-green-700"
                          }
                        >
                          {batch.summary.variance >= 0
                            ? `+${batch.summary.variance} pp`
                            : `${batch.summary.variance} pp`}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600">
                        {batch.activities
                          .map(
                            (a) =>
                              `${a.name}: ${a.actual_pct}%/${a.planned_pct}%`
                          )
                          .join(" · ")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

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
                Recorded inspection rounds for simulation{" "}
                {data?.simulation_id || data?.run_id || ""}
              </p>
            </div>
          </div>

          {rounds.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-sm text-slate-500">
              No inspection rounds recorded yet.
            </div>
          ) : (
            <div className="relative ml-3 space-y-6 border-l-2 border-slate-200 pl-7">
              {rounds.map((round) => {
                const roundActualPct = Math.min(
                  100,
                  Math.max(0, Number(round.actual_pct ?? 0))
                );
                const roundPlannedPct = Math.min(
                  100,
                  Math.max(0, Number(round.planned_pct ?? 0))
                );

                return (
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
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-slate-500">
                        Alerts linked: {round.alert_ids?.length || 0}
                      </p>
                      <p className="text-xs font-medium text-slate-600">
                        Actual: {roundActualPct}% · Planned: {roundPlannedPct}%
                      </p>
                    </div>
                    <div
                      className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"
                      role="progressbar"
                      aria-label={`Round ${String(round.round_id).toUpperCase()} actual progress`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={roundActualPct}
                    >
                      <div
                        className="h-full rounded-full bg-blue-600 transition-all"
                        style={{ width: `${roundActualPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export default SiteProgress;
