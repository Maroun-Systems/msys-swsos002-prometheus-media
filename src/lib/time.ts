/* Every time shown in the app, in PMEDIA_TIMEZONE (default
   America/Costa_Rica), independent of the server's own zone. */

export function timezone() {
  const value = process.env.PMEDIA_TIMEZONE?.trim() || "America/Costa_Rica";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return value;
  } catch {
    return "America/Costa_Rica";
  }
}

const cache = new Map<string, Intl.DateTimeFormat>();

/* "14 nov 2026, 22:05 GMT-6" */
export function dateTime(at: Date, zone = timezone()) {
  let format = cache.get(zone);
  if (!format) {
    format = new Intl.DateTimeFormat("es-CR", {
      timeZone: zone,
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
      timeZoneName: "short",
    });
    cache.set(zone, format);
  }
  return format.format(at);
}

/* "1:02:05" or "4:09" for a length in seconds. */
export function duration(seconds: number | null | undefined) {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return "";
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600),
    m = Math.floor((total % 3600) / 60),
    s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

/* "1,2 GB", "350 MB", "820 KB" */
export function fileSize(bytes: number | null | undefined) {
  if (bytes == null || !Number.isFinite(bytes) || bytes < 0) return "";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = bytes,
    unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value.toLocaleString("es-CR", { maximumFractionDigits: unit < 2 ? 0 : 1 })} ${units[unit]}`;
}
