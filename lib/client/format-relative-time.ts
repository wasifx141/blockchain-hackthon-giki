/**
 * Tiny relative-time formatter for dashboard rows.
 */

export function formatRelativeTime(timestamp: number, now = Date.now()): string {
  const deltaSec = Math.round((timestamp - now) / 1000);
  const abs = Math.abs(deltaSec);
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });

  if (abs < 60) {
    return rtf.format(deltaSec, "second");
  }
  const deltaMin = Math.round(deltaSec / 60);
  if (Math.abs(deltaMin) < 60) {
    return rtf.format(deltaMin, "minute");
  }
  const deltaHour = Math.round(deltaMin / 60);
  if (Math.abs(deltaHour) < 48) {
    return rtf.format(deltaHour, "hour");
  }
  const deltaDay = Math.round(deltaHour / 24);
  if (Math.abs(deltaDay) < 60) {
    return rtf.format(deltaDay, "day");
  }
  return new Date(timestamp).toLocaleString();
}
