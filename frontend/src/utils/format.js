export function formatTimestamp(value) {
  if (!value) return "Unavailable";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return String(value);
  return parsed.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatRunOptionLabel(run) {
  if (!run?.run_id) return "";
  const ms = Number(run.last_seen_ms || run.first_seen_ms || 0);
  if (!Number.isFinite(ms) || ms <= 0) {
    return `${run.run_id} (Historical)`;
  }
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) {
    return run.run_id;
  }
  const timeStr = d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${run.run_id} · ${timeStr}`;
}
