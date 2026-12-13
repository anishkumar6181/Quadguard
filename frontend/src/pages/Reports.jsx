import { useState } from "react";
import {
  FileText,
  Search,
  CalendarDays,
  Clock3,
  Files,
  FileCheck,
  Download,
} from "lucide-react";

import { quadguardApi } from "../services/api";
import { useSimulation } from "../context/simulationStore";
import { formatTimestamp } from "../utils/format";
import {
  ConnectionErrorBanner,
  SyncStatusBadge,
} from "../components/CloudTelemetrySections";

const Reports = () => {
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

  const [searchTerm, setSearchTerm] = useState("");
  const [downloadingId, setDownloadingId] = useState("");
  const [downloadError, setDownloadError] = useState("");

  const reportHistory = data?.reports || [];

  const filteredReports = reportHistory.filter((report) =>
    `${report.title || ""} ${report.summary || ""} ${report.roundId || ""} ${report.createdAt || ""}`
      .toLowerCase()
      .includes(searchTerm.toLowerCase())
  );

  const handleDownloadPdf = async (report) => {
    try {
      setDownloadError("");
      setDownloadingId(report.id);
      const targetRunId = data?.run_id || selectedRunOption || "latest";
      const response = await quadguardApi.downloadReportPdf(
        report.id,
        targetRunId
      );
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `quadguard-report-${report.id}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setDownloadError(
        err?.response?.data?.message || "Unable to download PDF report."
      );
    } finally {
      setDownloadingId("");
    }
  };

  if (loading && !data) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center bg-[#f7f9fc]">
        <div className="text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-blue-100 border-t-blue-600" />
          <p className="mt-4 text-sm text-slate-500">
            Loading inspection reports from AWS...
          </p>
        </div>
      </div>
    );
  }

  const latestReport = reportHistory[0] || null;

  return (
    <div className="min-h-screen w-full bg-[#f7f9fc] p-4 sm:p-6 lg:p-8">
      {/* Page Header */}
      <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Reports</h1>
          <p className="mt-1 text-sm text-slate-500">
            View and download round-based construction inspection reports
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

      <div className="mb-6 space-y-3">
        <ConnectionErrorBanner
          error={error}
          isStale={isStale}
          onRetry={refresh}
        />

        {downloadError && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700">
            {downloadError}
          </div>
        )}
      </div>

      {/* Summary Cards */}
      <div className="mb-8 grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">
                Total Reports
              </p>
              <h2 className="mt-3 text-3xl font-bold text-slate-800">
                {reportHistory.length}
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Simulation {data?.simulation_id || data?.run_id || "-"}
              </p>
            </div>

            <div className="rounded-xl bg-blue-50 p-3 text-blue-600">
              <Files size={24} />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">
                Latest Report
              </p>
              <h2 className="mt-3 text-xl font-bold text-slate-800">
                {latestReport ? latestReport.title : "No reports available"}
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                {latestReport
                  ? formatTimestamp(latestReport.createdAt)
                  : "Waiting for inspection data"}
              </p>
            </div>

            <div className="rounded-xl bg-green-50 p-3 text-green-600">
              <FileCheck size={24} />
            </div>
          </div>
        </div>
      </div>

      {/* Report History */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {/* Section Header */}
        <div className="flex flex-col gap-4 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-800">Report History</h2>
            <p className="mt-1 text-sm text-slate-500">
              Inspection summaries for{" "}
              {data?.simulation_id || data?.run_id || "-"}
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search
              size={17}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              placeholder="Search reports..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm text-slate-700 outline-none transition focus:border-blue-400 focus:bg-white"
            />
          </div>
        </div>

        {/* Desktop Table */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <th className="px-6 py-4">Report Name</th>
                <th className="px-6 py-4">Summary</th>
                <th className="px-6 py-4">Generated</th>
                <th className="px-6 py-4 text-right">PDF</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {filteredReports.map((report) => (
                <tr key={report.id} className="transition hover:bg-slate-50">
                  <td className="px-6 py-5">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                        <FileText size={19} />
                      </div>

                      <span className="text-sm font-semibold text-slate-800">
                        {report.title}
                      </span>
                    </div>
                  </td>

                  <td className="px-6 py-5 text-xs text-slate-600">
                    {report.summary || "Site inspection summary"}
                  </td>

                  <td className="px-6 py-5">
                    <div className="flex items-center gap-2 text-xs text-slate-600">
                      <CalendarDays size={15} className="text-slate-400" />
                      {formatTimestamp(report.createdAt)}
                    </div>
                  </td>

                  <td className="px-6 py-5 text-right">
                    <button
                      type="button"
                      disabled={downloadingId === report.id}
                      onClick={() => handleDownloadPdf(report)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-blue-600 transition hover:bg-blue-50 disabled:opacity-50"
                    >
                      <Download size={14} />
                      {downloadingId === report.id ? "Generating..." : "Download"}
                    </button>
                  </td>
                </tr>
              ))}

              {filteredReports.length === 0 && (
                <tr>
                  <td
                    colSpan="4"
                    className="px-6 py-12 text-center text-sm text-slate-500"
                  >
                    No reports found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Report List */}
        <div className="divide-y divide-slate-100 md:hidden">
          {filteredReports.map((report) => (
            <div key={report.id} className="p-5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                    <FileText size={19} />
                  </div>

                  <h3 className="text-sm font-semibold text-slate-800">
                    {report.title}
                  </h3>
                </div>

                <button
                  type="button"
                  disabled={downloadingId === report.id}
                  onClick={() => handleDownloadPdf(report)}
                  className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-blue-600"
                >
                  <Download size={14} />
                </button>
              </div>

              <p className="mt-2 text-xs text-slate-500">{report.summary}</p>

              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-500">
                <span className="flex items-center gap-1.5">
                  <Clock3 size={14} />
                  {formatTimestamp(report.createdAt)}
                </span>
              </div>
            </div>
          ))}

          {filteredReports.length === 0 && (
            <div className="px-5 py-12 text-center text-sm text-slate-500">
              No reports found.
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-col gap-2 border-t border-slate-100 bg-slate-50 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-slate-500">
            Showing {filteredReports.length} of {reportHistory.length} reports
          </p>

          <p className="text-xs text-slate-400">
            QuadGuard AWS Report Archive
          </p>
        </div>
      </div>
    </div>
  );
};

export default Reports;
