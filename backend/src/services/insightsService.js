import { config } from "../config.js";

function parseNumber(val, fallback = null) {
  if (val === null || val === undefined || val === "") return fallback;
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function normalizeStatus(status) {
  return String(status || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_");
}

function parseNaturalOrder(id) {
  const match = String(id || "").match(/(\d+)/);
  return match ? Number(match[1]) : Number.MAX_SAFE_INTEGER;
}

function formatAlertTitle(alertType, viewpointId) {
  const vpLabel = viewpointId ? ` at ${String(viewpointId).toUpperCase()}` : "";
  if (alertType === "unexpected_change") {
    return `Unexpected change${vpLabel}`;
  }
  if (alertType === "work_stalled") {
    return `Work stalled${vpLabel}`;
  }
  return `${String(alertType || "Site alert").replace(/_/g, " ")}${vpLabel}`;
}

function formatAlertMessage(alertType, viewpointId, roundId, matchedReason) {
  const cleanReason = String(matchedReason || "").trim();
  if (cleanReason) {
    return cleanReason;
  }
  const location = viewpointId ? String(viewpointId).toUpperCase() : "site";
  const roundText = roundId ? ` during Round ${String(roundId).toUpperCase()}` : "";
  if (alertType === "unexpected_change") {
    return `Unexpected structural change detected at ${location}${roundText}.`;
  }
  if (alertType === "work_stalled") {
    return `No construction progress detected at ${location}${roundText}.`;
  }
  return `Inspection alert raised at ${location}${roundText}.`;
}

function buildActivitiesFromProgress(progressObj) {
  if (!progressObj || typeof progressObj !== "object" || Array.isArray(progressObj)) {
    return [];
  }

  return Object.entries(progressObj)
    .filter(([, val]) => val && typeof val === "object")
    .map(([key, val]) => {
      const actual = parseNumber(val.actual ?? val.actual_pct, 0);
      const planned = parseNumber(val.planned ?? val.planned_pct, 0);
      const variance = parseNumber(
        val.variance,
        Math.round((actual - planned) * 10) / 10
      );
      return {
        task_id: key,
        id: key,
        name: key.replace(/\b\w/g, (c) => c.toUpperCase()),
        actual_pct: actual,
        planned_pct: planned,
        variance,
        status: val.status || "tracked"
      };
    });
}

function summarizeActivities(activities) {
  if (!activities.length) {
    return {
      actualPct: 0,
      plannedPct: 0,
      variance: 0,
      status: "no_data"
    };
  }

  const actualSum = activities.reduce((s, a) => s + a.actual_pct, 0);
  const plannedSum = activities.reduce((s, a) => s + a.planned_pct, 0);
  const actualPct = Math.round((actualSum / activities.length) * 10) / 10;
  const plannedPct = Math.round((plannedSum / activities.length) * 10) / 10;
  const variance = Math.round((actualPct - plannedPct) * 10) / 10;

  const hasBehind = activities.some((a) =>
    ["behind", "delayed", "stalled"].includes(normalizeStatus(a.status))
  );
  const allComplete = activities.every((a) => a.actual_pct >= 100);

  let status = "on_track";
  if (allComplete) status = "completed";
  else if (hasBehind || variance < 0) status = "behind_schedule";
  else if (variance > 0) status = "ahead_of_schedule";

  return { actualPct, plannedPct, variance, status };
}

function normalizeInspectionItem(item, index = 0) {
  const statusRaw = item.inspection_status || item.status || "unknown";
  const statusNorm = normalizeStatus(statusRaw);
  const stageSeen = item.stage ?? item.stage_seen ?? null;
  const depthChange = item.depth_change_m ?? item.lidar_depth_change_m ?? null;
  const batchRunId = item.batch_run_id || null;
  const seq = parseNumber(item.seq, null);
  const globalSeq = parseNumber(item.global_seq, null);

  // Unique identifier combining batch_run_id and seq
  const recordId =
    batchRunId && seq !== null
      ? `${batchRunId}#${seq}`
      : item.capture_id || String(globalSeq ?? index);

  return {
    record_id: recordId,
    capture_id: item.capture_id || "",
    batch_run_id: batchRunId,
    seq,
    global_seq: globalSeq,
    round_id: item.round_id || null,
    viewpoint_id: item.viewpoint_id || null,
    timestamp: item.timestamp || null,
    processed_at: item.processed_at || null,
    status: statusRaw,
    inspection_status: statusRaw,
    normalized_status: statusNorm,
    ai_mode: item.ai_mode || null,
    nova_valid: typeof item.nova_valid === "boolean" ? item.nova_valid : null,
    stage_seen: stageSeen,
    stage: stageSeen,
    change: item.change ?? null,
    confidence: parseNumber(item.confidence, null),
    lidar_valid_pct: parseNumber(item.lidar_valid_pct, null),
    lidar_depth_change_m: parseNumber(depthChange, null),
    depth_change_m: parseNumber(depthChange, null),
    lidar_moved: typeof item.lidar_moved === "boolean" ? item.lidar_moved : null,
    lidar_status:
      item.lidar_status ||
      (parseNumber(item.lidar_valid_pct, null) !== null ? "ok" : null),
    flags: Array.isArray(item.flags) ? item.flags : [],
    reason: item.reason || null,
    alerts: Array.isArray(item.alerts) ? item.alerts : [],
    progress:
      item.progress && typeof item.progress === "object" ? item.progress : null,
    photoAvailable: false
  };
}

function compareInspectionsNewest(a, b) {
  const gA = parseNumber(a.global_seq, null);
  const gB = parseNumber(b.global_seq, null);
  if (gA !== null && gB !== null && gA !== gB) {
    return gB - gA;
  }

  const seqA = parseNumber(a.seq, null);
  const seqB = parseNumber(b.seq, null);
  if (seqA !== null && seqB !== null && seqA !== seqB) {
    return seqB - seqA;
  }

  const timeA = String(a.timestamp || "");
  const timeB = String(b.timestamp || "");
  if (timeA !== timeB) {
    return timeB.localeCompare(timeA);
  }
  return String(b.record_id || "").localeCompare(String(a.record_id || ""));
}

function parseAlertTimestampMs(ts) {
  if (ts === null || ts === undefined || ts === "") return null;
  if (typeof ts === "number") {
    if (!Number.isFinite(ts) || ts <= 0) return null;
    // Normalize 10-digit Unix seconds to milliseconds
    return ts < 1e12 ? ts * 1000 : ts;
  }
  const raw = String(ts).trim();
  if (!raw) return null;
  if (/^\d+(\.\d+)?$/.test(raw)) {
    const num = Number(raw);
    if (!Number.isFinite(num) || num <= 0) return null;
    return num < 1e12 ? num * 1000 : num;
  }
  // Treat naive ISO / SQL timestamps without explicit offset/Z as UTC
  const hasZone = /([Zz]|[+-]\d{2}:?\d{2})$/.test(raw);
  const normalized = hasZone
    ? raw
    : `${raw.replace(" ", "T")}Z`;
  const parsed = Date.parse(normalized);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function compareAlertsNewestFirst(a, b) {
  const tsA = parseAlertTimestampMs(a.timestamp);
  const tsB = parseAlertTimestampMs(b.timestamp);

  // Timestamped alerts always sorted newest -> oldest, ahead of alerts without timestamps
  if (tsA !== null && tsB !== null) {
    if (tsB !== tsA) return tsB - tsA;
  } else if (tsA !== null) {
    return -1;
  } else if (tsB !== null) {
    return 1;
  }

  const gA = parseNumber(a.global_seq, parseNumber(a.seq, 0));
  const gB = parseNumber(b.global_seq, parseNumber(b.seq, 0));
  if (gB !== gA) return gB - gA;

  return String(b.alert_id || "").localeCompare(String(a.alert_id || ""));
}

function buildRoundsFromInspections(inspections, alerts) {
  const map = new Map();
  const chronological = [...inspections].sort((a, b) =>
    compareInspectionsNewest(b, a)
  );

  for (const insp of chronological) {
    const roundId = insp.round_id || "unknown";
    if (!map.has(roundId)) {
      map.set(roundId, {
        round_id: roundId,
        round_number: parseNaturalOrder(roundId),
        date: insp.timestamp || null,
        counters: {
          total: 0,
          baseline: 0,
          processed: 0,
          rejected: 0,
          duplicate: 0,
          not_inspected: 0
        },
        activities: [],
        alert_ids: []
      });
    }

    const entry = map.get(roundId);
    entry.counters.total += 1;
    if (insp.normalized_status === "baseline") entry.counters.baseline += 1;
    else if (insp.normalized_status === "processed") entry.counters.processed += 1;
    else if (insp.normalized_status === "rejected") entry.counters.rejected += 1;
    else if (insp.normalized_status === "duplicate") entry.counters.duplicate += 1;
    else if (["not_inspected", "skipped"].includes(insp.normalized_status)) {
      entry.counters.not_inspected += 1;
    }

    const reportTimestamp = insp.processed_at || insp.timestamp;
    if (reportTimestamp) {
      entry.date = reportTimestamp;
    }
    if (insp.progress) {
      entry.activities = buildActivitiesFromProgress(insp.progress);
    }
  }

  for (const alert of alerts) {
    if (alert.round_id && map.has(alert.round_id)) {
      map.get(alert.round_id).alert_ids.push(alert.alert_id);
    }
  }

  return Array.from(map.values())
    .sort((a, b) => a.round_number - b.round_number)
    .map((round) => {
      const summary = summarizeActivities(round.activities);
      const tasksObj = {};
      for (const act of round.activities) {
        tasksObj[act.task_id] = {
          actual_pct: act.actual_pct,
          planned_pct: act.planned_pct,
          variance: act.variance,
          status: act.status
        };
      }
      return {
        round_id: round.round_id,
        round_number: round.round_number,
        date: round.date,
        counters: round.counters,
        alert_ids: round.alert_ids,
        actual_pct: summary.actualPct,
        planned_pct: summary.plannedPct,
        variance: summary.variance,
        tasks: tasksObj
      };
    });
}

function buildViewpointsFromInspections(inspections) {
  const map = new Map();
  const chronological = [...inspections].sort((a, b) =>
    compareInspectionsNewest(b, a)
  );

  for (const insp of chronological) {
    if (!insp.viewpoint_id) continue;
    if (!map.has(insp.viewpoint_id)) {
      map.set(insp.viewpoint_id, {
        viewpoint_id: insp.viewpoint_id,
        name: String(insp.viewpoint_id).toUpperCase(),
        highest_verified_stage: null,
        last_inspection: null,
        inspection_history: []
      });
    }

    const vp = map.get(insp.viewpoint_id);
    vp.inspection_history.push({
      record_id: insp.record_id,
      capture_id: insp.capture_id,
      batch_run_id: insp.batch_run_id,
      seq: insp.seq,
      global_seq: insp.global_seq,
      round_id: insp.round_id,
      status: insp.status,
      stage_seen: insp.stage_seen,
      timestamp: insp.timestamp
    });
    vp.last_inspection = {
      record_id: insp.record_id,
      capture_id: insp.capture_id,
      batch_run_id: insp.batch_run_id,
      seq: insp.seq,
      global_seq: insp.global_seq,
      round_id: insp.round_id,
      status: insp.status,
      stage_seen: insp.stage_seen,
      timestamp: insp.timestamp
    };
    if (insp.stage_seen) {
      vp.highest_verified_stage = insp.stage_seen;
    }
  }

  return Array.from(map.values()).sort(
    (a, b) =>
      parseNaturalOrder(a.viewpoint_id) - parseNaturalOrder(b.viewpoint_id)
  );
}

function buildLidarSummary(inspections) {
  const withValid = inspections.filter((i) => i.lidar_valid_pct !== null);
  const avgValidPct =
    withValid.length > 0
      ? Math.round(
          (withValid.reduce((s, i) => s + i.lidar_valid_pct, 0) /
            withValid.length) *
            10
        ) / 10
      : null;

  const movedCount = inspections.filter((i) => i.lidar_moved === true).length;
  const faultCount = inspections.filter((i) =>
    (i.flags || []).some((f) => String(f).toLowerCase().includes("lidar"))
  ).length;

  const latestByViewpoint = [];
  const seenVp = new Set();
  for (const insp of inspections) {
    if (insp.viewpoint_id && !seenVp.has(insp.viewpoint_id)) {
      seenVp.add(insp.viewpoint_id);
      latestByViewpoint.push({
        record_id: insp.record_id,
        capture_id: insp.capture_id,
        batch_run_id: insp.batch_run_id,
        seq: insp.seq,
        global_seq: insp.global_seq,
        round_id: insp.round_id,
        viewpoint_id: insp.viewpoint_id,
        timestamp: insp.timestamp,
        lidar_valid_pct: insp.lidar_valid_pct,
        lidar_depth_change_m: insp.lidar_depth_change_m,
        lidar_moved: insp.lidar_moved,
        lidar_status: insp.lidar_status,
        status: insp.status
      });
    }
  }

  return {
    summary: {
      totalReadings: inspections.length,
      avgValidPct,
      movedCount,
      faultCount
    },
    latestByViewpoint: latestByViewpoint.sort(
      (a, b) =>
        parseNaturalOrder(a.viewpoint_id) - parseNaturalOrder(b.viewpoint_id)
    ),
    items: inspections.map((i) => ({
      record_id: i.record_id,
      capture_id: i.capture_id,
      batch_run_id: i.batch_run_id,
      seq: i.seq,
      global_seq: i.global_seq,
      round_id: i.round_id,
      viewpoint_id: i.viewpoint_id,
      timestamp: i.timestamp,
      status: i.status,
      lidar_valid_pct: i.lidar_valid_pct,
      lidar_depth_change_m: i.lidar_depth_change_m,
      lidar_moved: i.lidar_moved,
      lidar_status: i.lidar_status
    }))
  };
}

function buildBatchComparisons(batchProgressObj, batchIds = []) {
  if (!batchProgressObj || typeof batchProgressObj !== "object") {
    return [];
  }

  const orderedIds =
    Array.isArray(batchIds) && batchIds.length > 0
      ? batchIds.filter((id) => batchProgressObj[id])
      : Object.keys(batchProgressObj);

  for (const key of Object.keys(batchProgressObj)) {
    if (!orderedIds.includes(key)) {
      orderedIds.push(key);
    }
  }

  return orderedIds.map((batchRunId, index) => {
    const activities = buildActivitiesFromProgress(batchProgressObj[batchRunId]);
    const summary = summarizeActivities(activities);
    return {
      batch_index: index + 1,
      batch_run_id: batchRunId,
      activities,
      summary
    };
  });
}

export function normalizeInsightsPayload(
  raw,
  requestedRunId = "latest",
  scope = "simulation"
) {
  const runs = Array.isArray(raw?.runs)
    ? raw.runs.map((r) => ({
        run_id: String(r.run_id || ""),
        first_seen_ms: Number(r.first_seen_ms || 0),
        last_seen_ms: Number(r.last_seen_ms || 0)
      }))
    : [];
  const runsById = new Map(runs.map((run) => [run.run_id, run]));

  const simulations = Array.isArray(raw?.simulations)
    ? raw.simulations.map((s) => ({
        simulation_id: String(s.simulation_id || s.run_id || ""),
        run_id: String(s.run_id || ""),
        first_seen_ms: Number(s.first_seen_ms || 0),
        last_seen_ms: Number(
          s.last_seen_ms ||
            runsById.get(String(s.run_id || ""))?.last_seen_ms ||
            0
        ),
        batch_count: parseNumber(s.batch_count, 1)
      }))
      .sort(
        (a, b) =>
          (b.last_seen_ms || b.first_seen_ms) -
          (a.last_seen_ms || a.first_seen_ms)
      )
    : [];

  const rawInspections = Array.isArray(raw?.inspections) ? raw.inspections : [];
  const inspectionsById = new Map();
  rawInspections.forEach((item, idx) => {
    const inspection = normalizeInspectionItem(item, idx);
    const key =
      inspection.batch_run_id && inspection.seq !== null
        ? `${inspection.batch_run_id}#${inspection.seq}`
        : inspection.capture_id || inspection.record_id;
    const existing = inspectionsById.get(key);
    const currentTimestamp =
      parseAlertTimestampMs(inspection.processed_at) ??
      parseAlertTimestampMs(inspection.timestamp);
    const existingTimestamp = existing
      ? parseAlertTimestampMs(existing.processed_at) ??
        parseAlertTimestampMs(existing.timestamp)
      : null;

    if (!existing || (currentTimestamp ?? 0) > (existingTimestamp ?? 0)) {
      inspectionsById.set(key, inspection);
    }
  });
  const inspections = Array.from(inspectionsById.values()).sort(
    compareInspectionsNewest
  );

  const inspectionByRecordKey = new Map();
  const inspectionByCaptureId = new Map();
  for (const insp of inspections) {
    if (insp.batch_run_id && insp.seq !== null) {
      inspectionByRecordKey.set(`${insp.batch_run_id}#${insp.seq}`, insp);
    }
    if (insp.capture_id) {
      inspectionByCaptureId.set(insp.capture_id, insp);
    }
  }

  const rawAlerts = Array.isArray(raw?.alerts) ? raw.alerts : [];
  const alertsById = new Map();
  rawAlerts.forEach((a, idx) => {
    const batchRunId = a.batch_run_id || null;
    const seq = parseNumber(a.seq, null);
    const globalSeq = parseNumber(a.global_seq, null);
    const matched =
      (batchRunId && seq !== null
        ? inspectionByRecordKey.get(`${batchRunId}#${seq}`)
        : null) || inspectionByCaptureId.get(a.capture_id);

    const alertType = a.alert || a.type || "alert";
    const viewpointId = a.viewpoint_id || matched?.viewpoint_id || null;
    const roundId = a.round_id || matched?.round_id || null;

    // Use AWS generation times only; never replace missing timestamps.
    const alertTimestamp =
      a.timestamp ??
      a.generated_at ??
      a.alert_generated_at ??
      a.created_at ??
      null;

    const uniqueAlertId =
      batchRunId && seq !== null
        ? `${alertType}#${batchRunId}#${seq}`
        : `${alertType}#${a.capture_id || idx}#${globalSeq ?? seq ?? idx}`;

    const alert = {
      alert_id: uniqueAlertId,
      batch_run_id: batchRunId,
      seq,
      global_seq: globalSeq,
      capture_id: a.capture_id || null,
      type: alertType,
      alert: alertType,
      title: formatAlertTitle(alertType, viewpointId),
      message: formatAlertMessage(alertType, viewpointId, roundId, matched?.reason),
      viewpoint_id: viewpointId,
      round_id: roundId,
      timestamp: alertTimestamp,
      created_at: alertTimestamp,
      phone_status: a.status || "unknown",
      status: "open",
      is_active: true
    };
    const existing = alertsById.get(uniqueAlertId);
    if (
      !existing ||
      (parseAlertTimestampMs(alert.timestamp) ?? 0) >
        (parseAlertTimestampMs(existing.timestamp) ?? 0)
    ) {
      alertsById.set(uniqueAlertId, alert);
    }
  });
  const alerts = Array.from(alertsById.values()).sort(compareAlertsNewestFirst);

  const activities = buildActivitiesFromProgress(raw?.progress);
  const progressSummary = summarizeActivities(activities);

  let baseline = 0;
  let processed = 0;
  let rejected = 0;
  let duplicate = 0;
  let notInspected = 0;

  for (const insp of inspections) {
    if (insp.normalized_status === "baseline") baseline += 1;
    else if (insp.normalized_status === "processed") processed += 1;
    else if (insp.normalized_status === "rejected") rejected += 1;
    else if (insp.normalized_status === "duplicate") duplicate += 1;
    else if (["not_inspected", "skipped"].includes(insp.normalized_status)) {
      notInspected += 1;
    }
  }

  // Strictly use API count field for total inspection count
  const totalCount = parseNumber(raw?.count, inspections.length);
  const batchIds = Array.isArray(raw?.batch_ids) ? raw.batch_ids : [];
  const batchCount = parseNumber(
    raw?.batch_count,
    batchIds.length > 0 ? batchIds.length : 1
  );
  const simulationId = raw?.simulation_id || null;
  const batchProgress =
    raw?.batch_progress && typeof raw.batch_progress === "object"
      ? raw.batch_progress
      : {};
  const batchComparisons = buildBatchComparisons(batchProgress, batchIds);

  const rounds = buildRoundsFromInspections(inspections, alerts);
  const viewpoints = buildViewpointsFromInspections(inspections);
  const lidar = buildLidarSummary(inspections);

  const runId = raw?.run_id || null;
  const reports = [
    ...[...rounds].reverse().map((round) => ({
      id: `round-${round.round_id}`,
      roundId: round.round_id,
      runId,
      simulationId,
      title: `Round ${String(round.round_id).toUpperCase()} Inspection Report`,
      summary: `${round.counters.total} records (${round.counters.processed} processed, ${round.counters.baseline} baseline, ${round.counters.rejected} rejected) · ${round.actual_pct}% actual progress.`,
      createdAt: round.date,
      source: "aws",
      alertCount: round.alert_ids.length
    })),
    ...(runId || simulationId
      ? [
          {
            id: "run-summary",
            roundId: runId || simulationId,
            runId,
            simulationId,
            title: `Simulation ${simulationId || runId} — Full Summary Report`,
            summary: `${totalCount} total inspections across ${batchCount} batch(es) (${processed} processed, ${baseline} baseline, ${rejected} rejected, ${notInspected} not inspected, ${duplicate} duplicate) · ${alerts.length} alerts · ${progressSummary.actualPct}% latest batch progress.`,
            createdAt:
              inspections[0]?.processed_at || inspections[0]?.timestamp || null,
            source: "aws",
            alertCount: alerts.length
          }
        ]
      : [])
  ];

  return {
    requestedRunId,
    scope: raw?.scope || scope,
    run_id: runId,
    latest_run_id: raw?.latest_run_id || null,
    simulation_id: simulationId,
    batch_count: batchCount,
    batch_ids: batchIds,
    runs,
    simulations,
    count: totalCount,
    progress: raw?.progress || {},
    batch_progress: batchProgress,
    batchComparisons,
    activities,
    progressSummary,
    counters: {
      totalRecords: totalCount,
      totalUniqueInspections: Math.max(0, totalCount - duplicate),
      processedInspections: processed,
      baselineInspections: baseline,
      rejectedInspections: rejected,
      skippedInspections: notInspected,
      duplicates: duplicate,
      activeAlerts: alerts.length,
      totalAlerts: alerts.length
    },
    inspections,
    alerts,
    rounds,
    viewpoints,
    lidar,
    reports,
    fetchedAt: new Date().toISOString()
  };
}

export async function fetchAwsInsights(
  runId = "latest",
  externalSignal,
  scope = "simulation"
) {
  if (!config.awsApiBaseUrl) {
    const err = new Error(
      "AWS_API_BASE_URL is not configured in backend environment"
    );
    err.statusCode = 503;
    throw err;
  }

  const targetUrl = `${config.awsApiBaseUrl}/insights?run_id=${encodeURIComponent(
    String(runId || "latest")
  )}&scope=${encodeURIComponent(String(scope || "simulation"))}`;

  const timeoutSignal = AbortSignal.timeout(config.awsTimeoutMs);
  const signal = externalSignal
    ? AbortSignal.any([externalSignal, timeoutSignal])
    : timeoutSignal;

  let response;
  try {
    response = await fetch(targetUrl, {
      method: "GET",
      cache: "no-store",
      headers: {
        Accept: "application/json",
        "Cache-Control": "no-cache, no-store, max-age=0",
        Pragma: "no-cache"
      },
      signal
    });
  } catch (error) {
    if (error?.name === "TimeoutError" || error?.name === "AbortError") {
      throw error;
    }
    const upstreamErr = new Error("Unable to reach AWS insights API");
    upstreamErr.statusCode = 502;
    throw upstreamErr;
  }

  if (!response.ok) {
    const upstreamErr = new Error(
      `AWS insights API returned status ${response.status}`
    );
    upstreamErr.statusCode = response.status === 404 ? 404 : 502;
    throw upstreamErr;
  }

  let raw;
  try {
    raw = await response.json();
  } catch {
    const invalidResponse = new Error(
      "AWS insights API returned invalid JSON."
    );
    invalidResponse.statusCode = 502;
    throw invalidResponse;
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    const invalidResponse = new Error(
      "AWS insights API returned an invalid response."
    );
    invalidResponse.statusCode = 502;
    throw invalidResponse;
  }

  for (const field of [
    "runs",
    "simulations",
    "batch_ids",
    "inspections",
    "alerts"
  ]) {
    if (!Array.isArray(raw[field])) {
      const invalidResponse = new Error(
        `AWS insights API returned invalid ${field} data.`
      );
      invalidResponse.statusCode = 502;
      throw invalidResponse;
    }
  }

  for (const field of ["progress", "batch_progress"]) {
    if (
      !raw[field] ||
      typeof raw[field] !== "object" ||
      Array.isArray(raw[field])
    ) {
      const invalidResponse = new Error(
        `AWS insights API returned invalid ${field} data.`
      );
      invalidResponse.statusCode = 502;
      throw invalidResponse;
    }
  }

  if (!Number.isFinite(Number(raw.count)) || Number(raw.count) < 0) {
    const invalidResponse = new Error(
      "AWS insights API returned an invalid inspection count."
    );
    invalidResponse.statusCode = 502;
    throw invalidResponse;
  }

  return normalizeInsightsPayload(raw, runId, scope);
}

export async function checkInsightsApiHealth() {
  const startedAt = Date.now();
  if (!config.awsApiBaseUrl) {
    return {
      configured: false,
      connected: false,
      status: "unconfigured",
      latencyMs: 0
    };
  }

  try {
    const data = await fetchAwsInsights("latest", undefined, "simulation");
    return {
      configured: true,
      connected: true,
      status: "connected",
      latestRunId: data.latest_run_id,
      simulationId: data.simulation_id,
      batchCount: data.batch_count,
      totalCount: data.count,
      simulationsAvailable: data.simulations.length,
      latencyMs: Date.now() - startedAt
    };
  } catch (error) {
    return {
      configured: true,
      connected: false,
      status: error?.name === "TimeoutError" ? "timeout" : "error",
      errorCode: error?.name || "UpstreamError",
      latencyMs: Date.now() - startedAt
    };
  }
}
