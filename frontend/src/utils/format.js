export function formatTimestamp(value) {
  if (!value) return "Unavailable";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return String(value);
  return parsed.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
}

/**
 * Convert UTC alert timestamps to Asia/Kolkata (IST) with date, hours, minutes and seconds.
 * Never replaces missing timestamps with current system time; returns "Time unavailable".
 */
export function formatIstAlertTimestamp(value) {
  if (value === null || value === undefined || value === "") {
    return "Time unavailable";
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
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

export function formatSimulationOptionLabel(sim) {
  if (!sim) return "";
  const labelId = sim.simulation_id || sim.run_id || "";
  const batchPart =
    typeof sim.batch_count === "number" && sim.batch_count > 0
      ? ` (${sim.batch_count} ${sim.batch_count === 1 ? "batch" : "batches"})`
      : "";
  const ms = Number(sim.first_seen_ms || sim.last_seen_ms || 0);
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
  return `${labelId}${batchPart} · ${timeStr}`;
}
