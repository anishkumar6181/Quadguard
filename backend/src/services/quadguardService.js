import { config } from "../config.js";
import { ddbBatchGetItems, ddbGetItem, ddbScanAll } from "../aws.js";

const KNOWN_TASK_IDS = [
  "task#t_brick_east_f2",
  "task#t_brick_north_f2"
];

const KNOWN_VIEWPOINT_IDS = [
  "vp#vp01",
  "vp#vp02",
  "vp#vp03",
  "vp#vp04",
  "vp#vp05",
  "vp#vp06"
];

const DEFAULT_ROUND_COUNT = 8;

// Keys that must never be exposed to the frontend (internal LiDAR reference arrays & DB version-locking)
const BLOCKED_KEY_PATTERNS = [
  /^lidar_ref/i,
  /^ref_lidar/i,
  /^reference_lidar/i,
  /^reference_scan/i,
  /^reference_ranges/i,
  /^ref_scan/i,
  /^ref_ranges/i,
  /^raw_lidar/i,
  /^raw_scan/i,
  /^lidar_points/i,
  /^lidar_scan/i,
  /^scan_points/i,
  /^raw_image/i,
  /^image_bytes/i,
  /^photo_base64/i,
  /^image_base64/i,
  /^_?version$/i,
  /^lock_version$/i,
  /^ddb_version$/i,
  /^record_version$/i,
  /^version_lock$/i,
  /^optimistic_lock/i,
  /^etag$/i
];

function isBlockedField(key) {
  return BLOCKED_KEY_PATTERNS.some((pattern) => pattern.test(key));
}

/**
 * Recursively remove internal LiDAR reference arrays and database version-locking fields.
 */
export function sanitizeRecord(value) {
  if (Array.isArray(value)) {
    return value.map(sanitizeRecord);
  }
  if (value && typeof value === "object") {
    const clean = {};
    for (const [key, val] of Object.entries(value)) {
      if (isBlockedField(key)) {
        continue;
      }
      clean[key] = sanitizeRecord(val);
    }
    return clean;
  }
  return value;
}

function normalizeStatus(status) {
  return String(status || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_");
}

function parseNumber(val, fallback = null) {
  if (val === null || val === undefined || val === "") return fallback;
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function parseRoundNumber(roundId) {
  const match = String(roundId || "").match(/(\d+)/);
  return match ? Number(match[1]) : Number.MAX_SAFE_INTEGER;
}

function parseViewpointNumber(viewpointId) {
  const match = String(viewpointId || "").match(/(\d+)/);
  return match ? Number(match[1]) : Number.MAX_SAFE_INTEGER;
}

function getDuplicateCountForInspection(item) {
  if (Array.isArray(item.duplicates)) {
    return item.duplicates.length;
  }
  const num = parseNumber(item.duplicates, 0);
  if (num > 0) return num;
  if (item.is_duplicate === true || normalizeStatus(item.status) === "duplicate") {
    return 1;
  }
  if (Array.isArray(item.flags) && item.flags.some((f) => String(f).toLowerCase() === "duplicate")) {
    return 1;
  }
  return 0;
}

export function normalizeInspection(rawItem) {
  const item = sanitizeRecord(rawItem);
  const statusNorm = normalizeStatus(item.status);
  const novaValid = item.nova_valid === true;
  const aiSucceeded = statusNorm === "processed" && novaValid;
  const aiDegraded = statusNorm === "processed" && !novaValid;

  return {
    ...item,
    capture_id: item.capture_id || "",
    row_no: parseNumber(item.row_no, null),
    robot_id: item.robot_id || null,
    round_id: item.round_id || null,
    viewpoint_id: item.viewpoint_id || null,
    timestamp: item.timestamp || null,
    received_at: item.received_at || null,
    status: item.status || "unknown",
    normalized_status: statusNorm || "unknown",
    reason: item.reason || null,
    change: item.change ?? null,
    confidence: parseNumber(item.confidence, null),
    stage_seen: item.stage_seen || null,
    changes: Array.isArray(item.changes) ? item.changes : item.changes ? [item.changes] : [],
    ignored: Array.isArray(item.ignored) ? item.ignored : item.ignored ? [item.ignored] : [],
    image_issues: Array.isArray(item.image_issues)
      ? item.image_issues
      : item.image_issues
        ? [item.image_issues]
        : [],
    nova_valid: item.nova_valid ?? null,
    ai_mode: item.ai_mode || null,
    ai_succeeded: aiSucceeded,
    ai_degraded: aiDegraded,
    model_id: item.model_id || null,
    prompt_version: item.prompt_version || null,
    tokens_in: parseNumber(item.tokens_in, null),
    tokens_out: parseNumber(item.tokens_out, null),
    latency_ms: parseNumber(item.latency_ms, null),
    lidar_valid_pct: parseNumber(item.lidar_valid_pct, null),
    lidar_depth_change_m: parseNumber(item.lidar_depth_change_m, null),
    lidar_moved: typeof item.lidar_moved === "boolean" ? item.lidar_moved : null,
    lidar_status: item.lidar_status || null,
    camera_lidar: item.camera_lidar || null,
    task_id: item.task_id || null,
    task_pct_after: parseNumber(item.task_pct_after, null),
    alert_id: item.alert_id || null,
    flags: Array.isArray(item.flags) ? item.flags : item.flags ? [item.flags] : [],
    duplicates: item.duplicates ?? 0,
    duplicate_count: getDuplicateCountForInspection(item),
    photoAvailable: false
  };
}

export function normalizeAlert(rawItem) {
  const item = sanitizeRecord(rawItem);
  const statusNorm = normalizeStatus(item.status || "active");
  const isActive = !["resolved", "closed", "dismissed"].includes(statusNorm);

  return {
    ...item,
    alert_id: item.alert_id || "",
    type: item.type || "unknown",
    viewpoint_id: item.viewpoint_id || null,
    round_id: item.round_id || null,
    capture_id: item.capture_id || null,
    title: item.title || "Site Alert",
    message: item.message || "",
    created_at: item.created_at || null,
    phone_status: item.phone_status || "unknown",
    status: item.status || "active",
    is_active: isActive
  };
}

export function normalizeTask(rawItem) {
  const item = sanitizeRecord(rawItem);
  const taskId = item.task_id || String(item.id || "").replace(/^task#/, "");
  const actualPct = parseNumber(item.actual_pct, 0);
  const plannedPct = parseNumber(item.planned_pct, 0);
  const variance = parseNumber(item.variance, actualPct - plannedPct);

  return {
    ...item,
    id: item.id || `task#${taskId}`,
    task_id: taskId,
    name: item.name || taskId,
    stages: Array.isArray(item.stages) ? item.stages : [],
    planned_start: item.planned_start || null,
    planned_finish: item.planned_finish || null,
    verified: item.verified ?? [],
    actual_pct: actualPct,
    planned_pct: plannedPct,
    variance,
    status: item.status || "unknown",
    history: Array.isArray(item.history) ? item.history : []
  };
}

export function normalizeViewpoint(rawItem) {
  const item = sanitizeRecord(rawItem);
  const viewpointId =
    item.viewpoint_id || String(item.id || "").replace(/^vp#/, "");
  const historyList = Array.isArray(item.inspection_history)
    ? item.inspection_history
    : Array.isArray(item.history)
      ? item.history
      : [];
  const lastInspection =
    item.last_inspection ??
    item.last ??
    (historyList.length > 0 ? historyList[historyList.length - 1] : null);

  return {
    ...item,
    id: item.id || `vp#${viewpointId}`,
    viewpoint_id: viewpointId,
    name: item.name || item.label || viewpointId.toUpperCase(),
    highest_verified_stage:
      item.highest_verified_stage ?? item.highest_stage ?? null,
    last_inspection: lastInspection,
    inspection_history: historyList
  };
}

export function normalizeRound(rawItem) {
  const item = sanitizeRecord(rawItem);
  const roundId = item.round_id || String(item.id || "").replace(/^round#/, "");
  const progressSnapshot =
    item.progress_snapshot ||
    item.construction_progress ||
    item.progress ||
    null;

  const rawCounters =
    item.counters || item.counts || item.inspection_counters || null;
  let counters = rawCounters;
  if (rawCounters && typeof rawCounters === "object" && rawCounters.total === undefined) {
    const total =
      (parseNumber(rawCounters.baseline, 0) || 0) +
      (parseNumber(rawCounters.processed, 0) || 0) +
      (parseNumber(rawCounters.rejected, 0) || 0) +
      (parseNumber(rawCounters.not_inspected ?? rawCounters.skipped, 0) || 0);
    counters = { ...rawCounters, total };
  }

  return {
    ...item,
    id: item.id || `round#${roundId}`,
    round_id: roundId,
    round_number: parseRoundNumber(roundId),
    date: item.date || item.timestamp || item.created_at || null,
    counters,
    alert_ids: Array.isArray(item.alert_ids) ? item.alert_ids : [],
    progress: progressSnapshot
  };
}

function compareInspectionsDesc(a, b) {
  const rowA = parseNumber(a.row_no, null);
  const rowB = parseNumber(b.row_no, null);
  if (rowA !== null && rowB !== null && rowA !== rowB) {
    return rowB - rowA;
  }

  const recvA = String(a.received_at || a.timestamp || "");
  const recvB = String(b.received_at || b.timestamp || "");
  if (recvA !== recvB) {
    return recvB.localeCompare(recvA);
  }

  return String(b.capture_id || "").localeCompare(String(a.capture_id || ""));
}

function compareAlertsDesc(a, b) {
  const timeA = String(a.created_at || "");
  const timeB = String(b.created_at || "");
  if (timeA !== timeB) {
    return timeB.localeCompare(timeA);
  }
  return String(b.alert_id || "").localeCompare(String(a.alert_id || ""));
}

function buildKnownRoundIds(siteRecord) {
  const latestNum = parseRoundNumber(
    siteRecord?.latest_round_id ?? siteRecord?.latest_round
  );
  const maxRounds =
    Number.isFinite(latestNum) && latestNum < 100
      ? Math.max(DEFAULT_ROUND_COUNT, latestNum)
      : DEFAULT_ROUND_COUNT;

  const ids = [];
  for (let i = 1; i <= maxRounds; i += 1) {
    ids.push(`round#r${i}`);
  }
  return ids;
}

async function fetchKnownOrScanState(ids, prefix) {
  const keys = ids.map((id) => ({ id }));
  const batchItems = await ddbBatchGetItems(config.awsTables.state, keys);
  if (batchItems.length > 0) {
    return batchItems;
  }

  return ddbScanAll(config.awsTables.state, {
    FilterExpression: "begins_with(id, :prefix)",
    ExpressionAttributeValues: {
      ":prefix": prefix
    }
  });
}

function computeInspectionCounters(inspections, siteRecord) {
  let processed = 0;
  let baseline = 0;
  let rejected = 0;
  let skipped = 0;
  let rowDuplicates = 0;
  let aiValid = 0;
  let aiFailed = 0;
  let uniqueCount = 0;

  for (const item of inspections) {
    const status = item.normalized_status;
    if (status !== "duplicate") {
      uniqueCount += 1;
    }

    if (status === "baseline") {
      baseline += 1;
    } else if (status === "processed") {
      processed += 1;
      if (item.nova_valid === true) {
        aiValid += 1;
      } else {
        aiFailed += 1;
      }
    } else if (status === "rejected") {
      rejected += 1;
    } else if (["not_inspected", "skipped"].includes(status)) {
      skipped += 1;
    }

    rowDuplicates += item.duplicate_count;
  }

  const siteCounters = siteRecord?.counts || siteRecord?.counters || siteRecord || {};
  const siteDupCount = parseNumber(
    siteCounters.duplicates ??
      siteCounters.duplicate_count ??
      siteCounters.total_duplicates,
    null
  );

  const duplicates =
    rowDuplicates > 0 ? rowDuplicates : siteDupCount !== null ? siteDupCount : 0;

  return {
    totalUniqueInspections: uniqueCount,
    processedInspections: processed,
    baselineInspections: baseline,
    rejectedInspections: rejected,
    skippedInspections: skipped,
    duplicates,
    aiValidInspections: aiValid,
    aiFailedInspections: aiFailed
  };
}

function summarizeTasksProgress(tasks) {
  if (!tasks.length) {
    return {
      actualPct: 0,
      plannedPct: 0,
      variance: 0,
      status: "no_data"
    };
  }

  const actualSum = tasks.reduce((acc, t) => acc + (t.actual_pct || 0), 0);
  const plannedSum = tasks.reduce((acc, t) => acc + (t.planned_pct || 0), 0);
  const actualPct = Math.round((actualSum / tasks.length) * 10) / 10;
  const plannedPct = Math.round((plannedSum / tasks.length) * 10) / 10;
  const variance = Math.round((actualPct - plannedPct) * 10) / 10;

  const hasDelayed = tasks.some((t) =>
    ["delayed", "behind", "stalled"].includes(normalizeStatus(t.status))
  );
  const allCompleted = tasks.every((t) => (t.actual_pct || 0) >= 100);

  let status = "on_track";
  if (allCompleted) status = "completed";
  else if (hasDelayed || variance < 0) status = "behind_schedule";
  else if (variance > 0) status = "ahead_of_schedule";

  return {
    actualPct,
    plannedPct,
    variance,
    status
  };
}

export async function getSiteOverview() {
  const [rawSite, rawTasks, rawInspections, rawAlerts] = await Promise.all([
    ddbGetItem(config.awsTables.state, { id: "site" }),
    fetchKnownOrScanState(KNOWN_TASK_IDS, "task#"),
    ddbScanAll(config.awsTables.inspections),
    ddbScanAll(config.awsTables.alerts)
  ]);

  const site = rawSite ? sanitizeRecord(rawSite) : null;
  const tasks = rawTasks
    .map(normalizeTask)
    .sort((a, b) => a.task_id.localeCompare(b.task_id));
  const inspections = rawInspections
    .map(normalizeInspection)
    .sort(compareInspectionsDesc);
  const alerts = rawAlerts.map(normalizeAlert).sort(compareAlertsDesc);

  const inspectionCounters = computeInspectionCounters(inspections, site);
  const activeAlerts = alerts.filter((a) => a.is_active);
  const progressSummary = summarizeTasksProgress(tasks);

  return {
    site,
    counters: {
      ...inspectionCounters,
      activeAlerts: activeAlerts.length,
      totalAlerts: alerts.length
    },
    progress: progressSummary,
    tasks,
    recentAlerts: activeAlerts.slice(0, 5),
    recentInspections: inspections.slice(0, 5),
    fetchedAt: new Date().toISOString()
  };
}

export async function getProgress() {
  const stateItems = await ddbBatchGetItems(config.awsTables.state, [
    { id: "site" },
    ...KNOWN_TASK_IDS.map((id) => ({ id }))
  ]);

  let siteItem = stateItems.find((item) => item.id === "site") || null;
  let taskItems = stateItems.filter((item) =>
    String(item.id || "").startsWith("task#")
  );

  if (taskItems.length === 0) {
    taskItems = await ddbScanAll(config.awsTables.state, {
      FilterExpression: "begins_with(id, :prefix)",
      ExpressionAttributeValues: { ":prefix": "task#" }
    });
  }

  const site = siteItem ? sanitizeRecord(siteItem) : null;
  const tasks = taskItems
    .map(normalizeTask)
    .sort((a, b) => a.task_id.localeCompare(b.task_id));
  const summary = summarizeTasksProgress(tasks);

  return {
    site,
    summary,
    tasks,
    fetchedAt: new Date().toISOString()
  };
}

function extractRoundProgressSnapshot(round, tasks) {
  const snap = round.progress || {};
  const roundTasks = snap.tasks || round.tasks || {};

  // Try direct round-level values first
  let actualPct = parseNumber(
    snap.actual_pct ?? snap.overall_actual_pct ?? round.actual_pct,
    null
  );
  let plannedPct = parseNumber(
    snap.planned_pct ?? snap.overall_planned_pct ?? round.planned_pct,
    null
  );

  // Derive from roundTasks map/array if direct values aren't present
  const perTask = {};
  if (Array.isArray(roundTasks)) {
    for (const t of roundTasks) {
      if (t?.task_id) {
        perTask[t.task_id] = {
          actual_pct: parseNumber(t.actual_pct, 0),
          planned_pct: parseNumber(t.planned_pct, 0),
          variance: parseNumber(t.variance, 0)
        };
      }
    }
  } else if (roundTasks && typeof roundTasks === "object") {
    for (const [key, val] of Object.entries(roundTasks)) {
      if (val && typeof val === "object") {
        perTask[key] = {
          actual_pct: parseNumber(val.actual_pct, 0),
          planned_pct: parseNumber(val.planned_pct, 0),
          variance: parseNumber(val.variance, 0)
        };
      }
    }
  }

  // Also check task.history entries for this round_id
  for (const task of tasks) {
    if (!perTask[task.task_id] && Array.isArray(task.history)) {
      const histEntry = task.history.find(
        (h) => h && (h.round_id === round.round_id || h.round === round.round_id)
      );
      if (histEntry) {
        perTask[task.task_id] = {
          actual_pct: parseNumber(histEntry.actual_pct ?? histEntry.pct, 0),
          planned_pct: parseNumber(histEntry.planned_pct, 0),
          variance: parseNumber(histEntry.variance, 0)
        };
      }
    }
  }

  const taskValues = Object.values(perTask);
  if (actualPct === null && taskValues.length > 0) {
    actualPct =
      Math.round(
        (taskValues.reduce((s, t) => s + t.actual_pct, 0) / taskValues.length) *
          10
      ) / 10;
  }
  if (plannedPct === null && taskValues.length > 0) {
    plannedPct =
      Math.round(
        (taskValues.reduce((s, t) => s + t.planned_pct, 0) /
          taskValues.length) *
          10
      ) / 10;
  }

  const variance =
    actualPct !== null && plannedPct !== null
      ? Math.round((actualPct - plannedPct) * 10) / 10
      : parseNumber(snap.variance ?? round.variance, null);

  return {
    actualPct,
    plannedPct,
    variance,
    tasks: perTask
  };
}

export async function getProgressHistory() {
  const rawSite = await ddbGetItem(config.awsTables.state, { id: "site" });
  const roundIds = buildKnownRoundIds(rawSite);

  const [rawTasks, rawRounds] = await Promise.all([
    fetchKnownOrScanState(KNOWN_TASK_IDS, "task#"),
    fetchKnownOrScanState(roundIds, "round#")
  ]);

  const tasks = rawTasks
    .map(normalizeTask)
    .sort((a, b) => a.task_id.localeCompare(b.task_id));

  const rounds = rawRounds
    .map(normalizeRound)
    .sort((a, b) => a.round_number - b.round_number)
    .map((round) => {
      const snapshot = extractRoundProgressSnapshot(round, tasks);
      return {
        round_id: round.round_id,
        date: round.date,
        actual_pct: snapshot.actualPct,
        planned_pct: snapshot.plannedPct,
        variance: snapshot.variance,
        tasks: snapshot.tasks,
        counters: round.counters,
        alert_ids: round.alert_ids
      };
    });

  return {
    rounds,
    tasks: tasks.map((t) => ({
      task_id: t.task_id,
      name: t.name,
      actual_pct: t.actual_pct,
      planned_pct: t.planned_pct,
      variance: t.variance,
      history: t.history
    })),
    fetchedAt: new Date().toISOString()
  };
}

export async function getInspections(filters = {}) {
  const rawItems = await ddbScanAll(config.awsTables.inspections);
  let items = rawItems.map(normalizeInspection);

  if (filters.round) {
    const targetRound = String(filters.round).trim().toLowerCase();
    items = items.filter(
      (i) => String(i.round_id || "").toLowerCase() === targetRound
    );
  }

  if (filters.viewpoint) {
    const targetVp = String(filters.viewpoint).trim().toLowerCase();
    items = items.filter(
      (i) => String(i.viewpoint_id || "").toLowerCase() === targetVp
    );
  }

  if (filters.status) {
    const targetStatus = normalizeStatus(filters.status);
    if (targetStatus === "skipped" || targetStatus === "not_inspected") {
      items = items.filter((i) =>
        ["skipped", "not_inspected"].includes(i.normalized_status)
      );
    } else {
      items = items.filter((i) => i.normalized_status === targetStatus);
    }
  }

  if (filters.change !== undefined && filters.change !== "") {
    const targetChange = String(filters.change).trim().toLowerCase();
    if (["true", "yes", "1", "changed"].includes(targetChange)) {
      items = items.filter(
        (i) =>
          i.change === true ||
          String(i.change || "").toLowerCase() === "changed" ||
          i.changes.length > 0
      );
    } else if (["false", "no", "0", "none", "unchanged"].includes(targetChange)) {
      items = items.filter(
        (i) =>
          i.change === false ||
          String(i.change || "").toLowerCase() === "unchanged" ||
          (i.change === null && i.changes.length === 0)
      );
    } else {
      items = items.filter(
        (i) => String(i.change ?? "").toLowerCase() === targetChange
      );
    }
  }

  if (filters.search) {
    const q = String(filters.search).trim().toLowerCase();
    items = items.filter((i) =>
      [
        i.capture_id,
        i.robot_id,
        i.round_id,
        i.viewpoint_id,
        i.stage_seen,
        i.reason,
        i.status
      ]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(q))
    );
  }

  const sortDir = filters.sort === "asc" ? 1 : -1;
  const sortBy = filters.sortBy || "default";

  items.sort((a, b) => {
    if (sortBy === "timestamp") {
      const cmp = String(a.timestamp || "").localeCompare(String(b.timestamp || ""));
      return cmp !== 0 ? cmp * sortDir : compareInspectionsDesc(a, b) * -sortDir;
    }
    if (sortBy === "capture_id") {
      return String(a.capture_id || "").localeCompare(String(b.capture_id || "")) * sortDir;
    }
    return compareInspectionsDesc(a, b) * -sortDir;
  });

  const total = items.length;
  const page = Math.max(1, Number(filters.page || 1));
  const limit = Math.min(100, Math.max(1, Number(filters.limit || 20)));
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const offset = (page - 1) * limit;

  return {
    items: items.slice(offset, offset + limit),
    pagination: {
      page,
      limit,
      total,
      totalPages
    },
    summary: computeInspectionCounters(items, null),
    fetchedAt: new Date().toISOString()
  };
}

export async function getInspectionByCaptureId(captureId) {
  const item = await ddbGetItem(config.awsTables.inspections, {
    capture_id: captureId
  });
  return item ? normalizeInspection(item) : null;
}

export async function getViewpoints() {
  const rawViewpoints = await fetchKnownOrScanState(KNOWN_VIEWPOINT_IDS, "vp#");
  const items = rawViewpoints
    .map(normalizeViewpoint)
    .sort(
      (a, b) =>
        parseViewpointNumber(a.viewpoint_id) -
        parseViewpointNumber(b.viewpoint_id)
    );

  return {
    items,
    total: items.length,
    fetchedAt: new Date().toISOString()
  };
}

export async function getRounds() {
  const rawSite = await ddbGetItem(config.awsTables.state, { id: "site" });
  const roundIds = buildKnownRoundIds(rawSite);
  const rawRounds = await fetchKnownOrScanState(roundIds, "round#");

  const items = rawRounds
    .map(normalizeRound)
    .sort((a, b) => a.round_number - b.round_number);

  return {
    items,
    total: items.length,
    latestRound:
      rawSite?.latest_round_id ??
      rawSite?.latest_round ??
      items[items.length - 1]?.round_id ??
      null,
    fetchedAt: new Date().toISOString()
  };
}

export async function getAlerts(filters = {}) {
  const rawAlerts = await ddbScanAll(config.awsTables.alerts);
  const allAlerts = rawAlerts.map(normalizeAlert).sort(compareAlertsDesc);

  let items = allAlerts;

  if (filters.type) {
    const t = String(filters.type).trim().toLowerCase();
    items = items.filter((a) => String(a.type || "").toLowerCase() === t);
  }

  if (filters.status) {
    const s = normalizeStatus(filters.status);
    if (s === "active") {
      items = items.filter((a) => a.is_active);
    } else {
      items = items.filter((a) => normalizeStatus(a.status) === s);
    }
  }

  if (filters.phone_status) {
    const ps = normalizeStatus(filters.phone_status);
    items = items.filter((a) => normalizeStatus(a.phone_status) === ps);
  }

  if (filters.round) {
    const r = String(filters.round).trim().toLowerCase();
    items = items.filter((a) => String(a.round_id || "").toLowerCase() === r);
  }

  if (filters.viewpoint) {
    const v = String(filters.viewpoint).trim().toLowerCase();
    items = items.filter(
      (a) => String(a.viewpoint_id || "").toLowerCase() === v
    );
  }

  const total = items.length;
  const page = Math.max(1, Number(filters.page || 1));
  const limit = Math.min(100, Math.max(1, Number(filters.limit || 20)));
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const offset = (page - 1) * limit;

  const activeCount = allAlerts.filter((a) => a.is_active).length;

  const byType = {};
  const byPhoneStatus = {};
  for (const a of allAlerts) {
    byType[a.type] = (byType[a.type] || 0) + 1;
    byPhoneStatus[a.phone_status] = (byPhoneStatus[a.phone_status] || 0) + 1;
  }

  return {
    items: items.slice(offset, offset + limit),
    pagination: {
      page,
      limit,
      total,
      totalPages
    },
    summary: {
      total: allAlerts.length,
      active: activeCount,
      resolved: allAlerts.length - activeCount,
      byType,
      byPhoneStatus
    },
    fetchedAt: new Date().toISOString()
  };
}

export async function getLidarTelemetry(filters = {}) {
  const rawInspections = await ddbScanAll(config.awsTables.inspections);
  let items = rawInspections
    .map(normalizeInspection)
    .sort(compareInspectionsDesc);

  if (filters.round) {
    const r = String(filters.round).trim().toLowerCase();
    items = items.filter((i) => String(i.round_id || "").toLowerCase() === r);
  }

  if (filters.viewpoint) {
    const v = String(filters.viewpoint).trim().toLowerCase();
    items = items.filter(
      (i) => String(i.viewpoint_id || "").toLowerCase() === v
    );
  }

  const withValidPct = items.filter((i) => i.lidar_valid_pct !== null);
  const avgValidPct =
    withValidPct.length > 0
      ? Math.round(
          (withValidPct.reduce((s, i) => s + i.lidar_valid_pct, 0) /
            withValidPct.length) *
            10
        ) / 10
      : null;

  const movedCount = items.filter((i) => i.lidar_moved === true).length;
  const faultCount = items.filter((i) => {
    const ls = normalizeStatus(i.lidar_status);
    return ls && !["ok", "valid", "healthy", "normal"].includes(ls);
  }).length;

  const agreementCounts = {};
  for (const i of items) {
    if (i.camera_lidar) {
      agreementCounts[i.camera_lidar] =
        (agreementCounts[i.camera_lidar] || 0) + 1;
    }
  }

  const latestByViewpoint = [];
  const seenVp = new Set();
  for (const item of items) {
    if (item.viewpoint_id && !seenVp.has(item.viewpoint_id)) {
      seenVp.add(item.viewpoint_id);
      latestByViewpoint.push({
        capture_id: item.capture_id,
        round_id: item.round_id,
        viewpoint_id: item.viewpoint_id,
        timestamp: item.timestamp,
        lidar_valid_pct: item.lidar_valid_pct,
        lidar_depth_change_m: item.lidar_depth_change_m,
        lidar_moved: item.lidar_moved,
        lidar_status: item.lidar_status,
        camera_lidar: item.camera_lidar,
        status: item.status
      });
    }
  }

  const total = items.length;
  const page = Math.max(1, Number(filters.page || 1));
  const limit = Math.min(100, Math.max(1, Number(filters.limit || 20)));
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const offset = (page - 1) * limit;

  const telemetryItems = items.slice(offset, offset + limit).map((i) => ({
    capture_id: i.capture_id,
    round_id: i.round_id,
    viewpoint_id: i.viewpoint_id,
    robot_id: i.robot_id,
    timestamp: i.timestamp,
    status: i.status,
    lidar_valid_pct: i.lidar_valid_pct,
    lidar_depth_change_m: i.lidar_depth_change_m,
    lidar_moved: i.lidar_moved,
    lidar_status: i.lidar_status,
    camera_lidar: i.camera_lidar
  }));

  return {
    summary: {
      totalReadings: items.length,
      avgValidPct,
      movedCount,
      faultCount,
      cameraLidarAgreement: agreementCounts
    },
    latestByViewpoint: latestByViewpoint.sort(
      (a, b) =>
        parseViewpointNumber(a.viewpoint_id) -
        parseViewpointNumber(b.viewpoint_id)
    ),
    items: telemetryItems,
    pagination: {
      page,
      limit,
      total,
      totalPages
    },
    fetchedAt: new Date().toISOString()
  };
}
