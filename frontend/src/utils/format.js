function parseUtcOrIsoDate(value) {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value <= 0) return null;
    const ms = value < 1e12 ? value * 1000 : value;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const raw = String(value).trim();
  if (!raw) return null;
  if (/^\d+(\.\d+)?$/.test(raw)) {
    const num = Number(raw);
    if (!Number.isFinite(num) || num <= 0) return null;
    const d = new Date(num < 1e12 ? num * 1000 : num);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const hasZone = /([Zz]|[+-]\d{2}:?\d{2})$/.test(raw);
  const normalized = hasZone ? raw : `${raw.replace(" ", "T")}Z`;
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function formatTimestamp(value) {
  if (!value) return "Unavailable";
  const parsed = parseUtcOrIsoDate(value);
  if (!parsed) return String(value);
  return `${parsed.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  })} IST`;
}

/**
 * Convert UTC alert timestamps to Asia/Kolkata (IST) with date, hours, minutes and seconds.
 * Never replaces missing timestamps with current system time; returns "Time unavailable".
 */
export function formatIstAlertTimestamp(value) {
  const parsed = parseUtcOrIsoDate(value);
  if (!parsed) {
    return "Time unavailable";
  }
  const formatted = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  }).format(parsed);

  return `${formatted} IST`;
}

export function formatAlertTypeLabel(type) {
  if (type === "unexpected_change") return "Unexpected Change";
  if (type === "work_stalled") return "Work Stalled";
  return String(type || "Alert")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function formatPhoneStatusLabel(status) {
  const s = String(status || "unknown").toLowerCase();
  if (s === "sent") return "Sent";
  if (s === "sent_late") return "Sent Late";
  if (s === "queued") return "Queued";
  if (s === "failed") return "Failed";
  return s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function formatCompactBatchLabel(batchRunId) {
  if (!batchRunId) return null;
  const match = String(batchRunId).match(/-(\d{2,})$/);
  if (match) {
    return `Batch ${match[1]}`;
  }
  return String(batchRunId);
}

export function formatSimulationOptionLabel(sim) {
  if (!sim) return "";
  const labelId = sim.simulation_id || sim.run_id || "";
  const batchPart =
    typeof sim.batch_count === "number" && sim.batch_count > 0
      ? ` (${sim.batch_count} ${sim.batch_count === 1 ? "batch" : "batches"})`
      : "";
  const ms = Number(sim.last_seen_ms || sim.first_seen_ms || 0);
  if (!Number.isFinite(ms) || ms <= 0) {
    return `${labelId}${batchPart} (Historical)`;
  }
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) {
    return `${labelId}${batchPart}`;
  }
  const timeStr = d.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${labelId}${batchPart} · ${timeStr} IST`;
}
