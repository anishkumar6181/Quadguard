import { useRef, useState } from "react";
import {
  MapPin,
  Plus,
  Trash2,
  Save,
  Crosshair,
  ClipboardList,
  MousePointer2,
  CheckCircle2,
  Building2,
  RotateCcw,
} from "lucide-react";

import { useSimulation } from "../context/simulationStore";
import { formatTimestamp } from "../utils/format";
import {
  ConnectionErrorBanner,
  SyncStatusBadge,
} from "../components/CloudTelemetrySections";

const SiteMapping = () => {
  const mapRef = useRef(null);

  const [localViewpoints, setLocalViewpoints] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [saved, setSaved] = useState(false);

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

  const awsViewpoints = (data?.viewpoints || []).map((vp) => ({
    ...vp,
    id: vp.viewpoint_id,
    isAws: true,
    x: typeof vp.x === "number" ? vp.x : null,
    y: typeof vp.y === "number" ? vp.y : null,
  }));

  const combinedViewpoints = [...awsViewpoints, ...localViewpoints];
  const positionedViewpoints = combinedViewpoints.filter(
    (point) => Number.isFinite(point.x) && Number.isFinite(point.y)
  );
  const hasAwsMapCoordinates = awsViewpoints.some(
    (point) => Number.isFinite(point.x) && Number.isFinite(point.y)
  );

  const addViewpoint = (event) => {
    const rect = mapRef.current.getBoundingClientRect();

    const x = ((event.clientX - rect.left) / rect.width) * 100;
    const y = ((event.clientY - rect.top) / rect.height) * 100;

    const newPoint = {
      id: `local-${Date.now()}`,
      name: `Custom Viewpoint ${localViewpoints.length + 1}`,
      instruction: "",
      x,
      y,
      isAws: false,
    };

    setLocalViewpoints((prev) => [...prev, newPoint]);
    setSelectedId(newPoint.id);
    setSaved(false);
  };

  const updateViewpoint = (id, field, value) => {
    setLocalViewpoints((prev) =>
      prev.map((point) =>
        point.id === id ? { ...point, [field]: value } : point
      )
    );
    setSaved(false);
  };

  const deleteViewpoint = (id) => {
    setLocalViewpoints((prev) => prev.filter((point) => point.id !== id));

    if (selectedId === id) {
      setSelectedId(null);
    }

    setSaved(false);
  };

  const saveViewpoints = () => {
    if (localViewpoints.length === 0) return;
    setSaved(true);
  };

  const resetViewpoints = () => {
    setLocalViewpoints([]);
    setSelectedId(null);
    setSaved(false);
  };

  const selectedPoint = combinedViewpoints.find(
    (point) => point.id === selectedId
  );

  return (
    <div className="min-h-screen w-full bg-[#f7f9fc] p-4 sm:p-6 lg:p-8">
      {/* Page Header */}
      <div className="mb-7 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Site Mapping</h1>

          <p className="mt-1 text-sm text-slate-500">
            Monitor AWS-tracked inspection viewpoints and plan additional points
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

      <div className="mb-6">
        <ConnectionErrorBanner
          error={error}
          isStale={isStale}
          onRetry={refresh}
        />
      </div>

      {/* Summary Cards */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">
                Active Viewpoints
              </p>

              <h2 className="mt-2 text-3xl font-bold text-slate-800">
                {combinedViewpoints.length}
              </h2>

              <p className="mt-1 text-xs text-slate-400">
                {awsViewpoints.length} AWS simulation · {localViewpoints.length}{" "}
                session draft
              </p>
            </div>

            <div className="rounded-xl bg-blue-50 p-3 text-blue-600">
              <Crosshair size={24} />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">
                AWS Viewpoint Sync
              </p>

              <h2 className="mt-2 text-xl font-bold text-slate-800">
                {loading && !data
                  ? "Loading..."
                  : error
                    ? "Unavailable"
                    : awsViewpoints.length > 0
                      ? "Synchronized"
                      : "No AWS Viewpoints"}
              </h2>

              <p className="mt-1 text-xs text-slate-400">
                {saved
                  ? "Draft viewpoints saved in this session"
                  : `Viewpoints derived from ${data?.simulation_id || data?.run_id || "active simulation"}`}
              </p>
            </div>

            <div
              className={`rounded-xl p-3 ${
                error
                  ? "bg-red-50 text-red-600"
                  : awsViewpoints.length > 0
                    ? "bg-green-50 text-green-600"
                    : "bg-amber-50 text-amber-600"
              }`}
            >
              {awsViewpoints.length > 0 && !error ? (
                <CheckCircle2 size={24} />
              ) : (
                <ClipboardList size={24} />
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Instructions */}
      <div className="mb-6 flex items-start gap-3 rounded-xl border border-blue-100 bg-blue-50 p-4">
        <MousePointer2 size={20} className="mt-0.5 shrink-0 text-blue-600" />

        <div>
          <h3 className="text-sm font-semibold text-blue-900">
            How to inspect and add viewpoints
          </h3>

          <p className="mt-1 text-xs leading-5 text-blue-800">
            Select any AWS-tracked viewpoint marker to view its highest verified
            construction stage and last inspection timestamp, or click anywhere
            on the site map to add a temporary planning marker.
          </p>
        </div>
      </div>

      {/* Main Mapping Section */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Site Map */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm xl:col-span-2">
          <div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-800">
                Construction Site Map
              </h2>

              <p className="mt-1 text-xs text-slate-500">
                Click a marker to inspect AWS status or click map to add draft
                point
              </p>
            </div>

            <span className="flex w-fit items-center gap-2 rounded-lg bg-blue-50 px-3 py-2 text-xs font-medium text-blue-700">
              <Plus size={15} />
              Add Viewpoint
            </span>
          </div>

          {/* Interactive Map Area */}
          <div className="p-4 sm:p-6">
            <div
              ref={mapRef}
              onClick={addViewpoint}
              className="relative min-h-[400px] cursor-crosshair overflow-hidden rounded-xl border border-slate-200 bg-[#eef2f6] sm:min-h-[520px]"
              style={{
                backgroundImage:
                  "linear-gradient(rgba(148,163,184,0.13) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.13) 1px, transparent 1px)",
                backgroundSize: "30px 30px",
              }}
            >
              {/* Illustrative Site Layout */}
              <div className="pointer-events-none absolute inset-0 p-5 sm:p-8">
                <div className="absolute left-[24%] top-[18%] flex h-[43%] w-[52%] flex-col items-center justify-center rounded-lg border-2 border-slate-400 bg-slate-200/90">
                  <Building2 size={34} className="mb-2 text-slate-500" />
                  <span className="text-sm font-bold text-slate-700">
                    Main Building
                  </span>
                  <span className="mt-1 text-[10px] text-slate-500">
                    Construction Structure
                  </span>
                </div>

                <div className="absolute bottom-[12%] left-[8%] flex h-[18%] w-[28%] items-center justify-center rounded-lg border-2 border-dashed border-slate-400 bg-slate-200/80">
                  <span className="text-center text-xs font-semibold text-slate-600">
                    Material Storage
                  </span>
                </div>

                <div className="absolute bottom-[12%] right-[8%] flex h-[18%] w-[28%] items-center justify-center rounded-lg border-2 border-dashed border-slate-400 bg-slate-200/80">
                  <span className="text-center text-xs font-semibold text-slate-600">
                    Open Site Area
                  </span>
                </div>

                <div className="absolute left-[42%] top-[77%] flex items-center gap-2">
                  <div className="h-2 w-2 rounded-full bg-slate-500" />
                  <span className="text-xs font-semibold text-slate-600">
                    Site Entrance
                  </span>
                </div>
              </div>

              {/* Viewpoint Markers */}
              {positionedViewpoints.map((point, index) => (
                <button
                  key={point.id}
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    setSelectedId(point.id);
                  }}
                  style={{
                    left: `${point.x}%`,
                    top: `${point.y}%`,
                  }}
                  className="absolute z-10 -translate-x-1/2 -translate-y-1/2"
                  title={point.name}
                >
                  <div
                    className={`flex h-9 w-9 items-center justify-center rounded-full border-2 border-white shadow-lg transition ${
                      selectedId === point.id
                        ? "scale-125 bg-blue-700 text-white"
                        : point.isAws
                          ? "bg-blue-600 text-white hover:scale-110"
                          : "bg-indigo-500 text-white hover:scale-110"
                    }`}
                  >
                    <MapPin size={19} fill="currentColor" />
                  </div>

                  <span className="absolute left-1/2 top-10 -translate-x-1/2 whitespace-nowrap rounded-md bg-white px-2 py-1 text-[10px] font-bold text-slate-700 shadow">
                    {point.isAws
                      ? String(point.viewpoint_id).toUpperCase()
                      : point.name || `Viewpoint ${index + 1}`}
                  </span>
                </button>
              ))}

              {awsViewpoints.length === 0 && localViewpoints.length === 0 && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="rounded-xl border border-slate-200 bg-white/95 px-5 py-4 text-center shadow-sm">
                    <MapPin size={27} className="mx-auto mb-2 text-blue-600" />
                    <p className="text-sm font-semibold text-slate-700">
                      Select your first viewpoint
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Click anywhere on the map
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-4 text-xs text-slate-500">
                {positionedViewpoints.some((point) => point.isAws) && (
                  <span className="flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded-full bg-blue-600" />
                    AWS Viewpoint
                  </span>
                )}
                {localViewpoints.length > 0 && (
                  <span className="flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded-full bg-indigo-500" />
                    Draft Viewpoint
                  </span>
                )}
              </div>

              <p className="text-xs text-slate-400">
                {awsViewpoints.length > 0 && !hasAwsMapCoordinates
                  ? "AWS coordinates unavailable; choose a viewpoint from the list."
                  : "Illustrative site layout; AWS markers require coordinates."}
              </p>
            </div>
          </div>
        </div>

        {/* Viewpoint Management Panel */}
        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 p-5">
            <h2 className="text-lg font-bold text-slate-800">
              Inspection Viewpoints
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              AWS site viewpoints and session draft locations
            </p>
          </div>

          <div className="max-h-[450px] space-y-3 overflow-y-auto p-4">
            {combinedViewpoints.length === 0 ? (
              <div className="flex min-h-[250px] flex-col items-center justify-center text-center">
                <div className="mb-3 rounded-full bg-slate-100 p-4">
                  <MapPin size={27} className="text-slate-400" />
                </div>
                <h3 className="text-sm font-semibold text-slate-700">
                  No Viewpoints Found
                </h3>
                <p className="mt-2 max-w-[220px] text-xs leading-5 text-slate-400">
                  Click on the site map to add a draft viewpoint.
                </p>
              </div>
            ) : (
              combinedViewpoints.map((point, index) => (
                <button
                  key={point.id}
                  type="button"
                  onClick={() => setSelectedId(point.id)}
                  className={`w-full rounded-xl border p-4 text-left transition ${
                    selectedId === point.id
                      ? "border-blue-300 bg-blue-50/70"
                      : "border-slate-200 bg-white hover:border-blue-200"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-100 text-xs font-bold text-blue-700">
                        {point.isAws
                          ? String(point.viewpoint_id).toUpperCase()
                          : index + 1}
                      </div>

                      <div>
                        <p className="text-sm font-semibold text-slate-800">
                          {point.name || `Viewpoint ${index + 1}`}
                        </p>

                        <p className="mt-1 text-[11px] text-slate-500">
                          {point.isAws
                            ? `Stage: ${point.highest_verified_stage || "Baseline / None"}`
                            : "Session Draft Location"}
                        </p>
                      </div>
                    </div>

                    <MapPin size={17} className="text-blue-600" />
                  </div>
                </button>
              ))
            )}
          </div>

          {selectedPoint && selectedPoint.isAws && (
            <div className="border-t border-slate-100 p-5 text-xs">
              <h3 className="mb-3 text-sm font-bold text-slate-800">
                AWS Viewpoint Details ({selectedPoint.viewpoint_id.toUpperCase()})
              </h3>
              <div className="space-y-2 text-slate-600">
                <p>
                  <span className="font-semibold text-slate-700">
                    Highest Verified Stage:{" "}
                  </span>
                  {selectedPoint.highest_verified_stage || "Baseline / None"}
                </p>
                <p>
                  <span className="font-semibold text-slate-700">
                    Recorded Inspections:{" "}
                  </span>
                  {selectedPoint.inspection_history?.length || 0}
                </p>
                {selectedPoint.last_inspection && (
                  <p>
                    <span className="font-semibold text-slate-700">
                      Last Inspection:{" "}
                    </span>
                    {selectedPoint.last_inspection.capture_id || "-"} ·{" "}
                    {formatTimestamp(selectedPoint.last_inspection.timestamp)}
                  </p>
                )}
              </div>
            </div>
          )}

          {selectedPoint && !selectedPoint.isAws && (
            <div className="border-t border-slate-100 p-5">
              <h3 className="mb-4 text-sm font-bold text-slate-800">
                Edit Draft Viewpoint
              </h3>

              <label className="mb-2 block text-xs font-medium text-slate-600">
                Viewpoint Name
              </label>

              <input
                type="text"
                value={selectedPoint.name}
                onChange={(e) =>
                  updateViewpoint(selectedPoint.id, "name", e.target.value)
                }
                className="mb-4 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-blue-400"
                placeholder="Enter viewpoint name"
              />

              <label className="mb-2 block text-xs font-medium text-slate-600">
                Inspection Instructions
              </label>

              <textarea
                rows="3"
                value={selectedPoint.instruction}
                onChange={(e) =>
                  updateViewpoint(
                    selectedPoint.id,
                    "instruction",
                    e.target.value
                  )
                }
                className="w-full resize-none rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-blue-400"
                placeholder="Example: Inspect building front and capture progress..."
              />

              <button
                type="button"
                onClick={() => deleteViewpoint(selectedPoint.id)}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg border border-red-200 py-2.5 text-sm font-medium text-red-600 transition hover:bg-red-50"
              >
                <Trash2 size={16} />
                Remove Draft Viewpoint
              </button>
            </div>
          )}

          <div className="space-y-3 border-t border-slate-100 p-5">
            <button
              type="button"
              onClick={saveViewpoints}
              disabled={localViewpoints.length === 0}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Save size={17} />
              Save Draft Viewpoints
            </button>

            <button
              type="button"
              onClick={resetViewpoints}
              disabled={localViewpoints.length === 0}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 py-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RotateCcw size={16} />
              Clear Draft Viewpoints
            </button>
          </div>
        </div>
      </div>

      <div className="mt-6 rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-start gap-3">
          <div className="rounded-lg bg-blue-50 p-2 text-blue-600">
            <ClipboardList size={20} />
          </div>

          <div>
            <h3 className="text-sm font-bold text-slate-800">
              Inspection Point Configuration
            </h3>

            <p className="mt-1 text-xs leading-5 text-slate-500">
              AWS viewpoints reflect live telemetry for the active simulation
              run without exposing internal sensor reference arrays.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SiteMapping;
