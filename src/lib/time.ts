// Stored UTC, shown IST (section 12).
const TZ = "Asia/Kolkata";

export const istYmd = (d: Date | string = new Date()) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(d));
export const addDays = (ymd: string, n: number) => {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export const istIso = (ymd: string, hhmm: string) =>
  new Date(`${ymd}T${hhmm}:00+05:30`).toISOString();
export const inputToIso = (local: string) =>
  new Date(`${local}:00+05:30`).toISOString();
export const istTime = (d: string | Date) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(d));
export const isoToInput = (iso: string) => `${istYmd(iso)}T${istTime(iso)}`;
export const fmtDate = (d: string | Date) => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).formatToParts(
    new Date(d.toString().length === 10 ? `${d}T12:00:00+05:30` : d),
  );
  const get = (t: string) => parts.find((x) => x.type === t)?.value;
  return `${get("weekday")} ${get("day")} ${get("month")} ${get("year")}`;
};
export const fmtDateShort = (d: string | Date) =>
  new Intl.DateTimeFormat("en-IN", {
    timeZone: TZ,
    day: "numeric",
    month: "short",
  }).format(new Date(d.toString().length === 10 ? `${d}T12:00:00+05:30` : d));
export const fmtDateTime = (d: string | Date) =>
  `${fmtDateShort(d)}, ${istTime(d)}`;
export const fmtRange = (s: string, e: string) =>
  istYmd(s) === istYmd(e)
    ? `${istTime(s)} – ${istTime(e)}`
    : `${fmtDateTime(s)} – ${fmtDateTime(e)}`;
export const monthKey = (ymd: string) => ymd.slice(0, 7);
export const validMonth = (value: string) =>
  /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
export const validDate = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value;
};
export const monthLabel = (ym: string) =>
  new Intl.DateTimeFormat("en-IN", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${ym}-15T00:00:00Z`));
export const addMonths = (ym: string, n: number) => {
  const d = new Date(`${ym}-15T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 7);
};
