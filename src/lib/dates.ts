// Dates are stored as plain "YYYY-MM-DD" strings: timezone-proof and human-readable.

export function parseDay(s: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function toDayString(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function today(): string {
  return toDayString(new Date());
}

export function addDays(s: string, n: number): string {
  const d = parseDay(s);
  if (!d) return s;
  d.setDate(d.getDate() + n);
  return toDayString(d);
}

export function daysBetween(a: string, b: string): number {
  const da = parseDay(a);
  const db = parseDay(b);
  if (!da || !db) return 0;
  return Math.round((db.getTime() - da.getTime()) / 86_400_000);
}

/** All days from start to end inclusive (capped to keep the UI sane). */
export function dayRange(start: string, end: string, cap = 60): string[] {
  if (!parseDay(start)) return [];
  const last = parseDay(end) ? end : start;
  const out: string[] = [];
  let cur = start;
  while (cur <= last && out.length < cap) {
    out.push(cur);
    cur = addDays(cur, 1);
  }
  return out;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function formatDay(s: string, opts: { weekday?: boolean; year?: boolean } = {}): string {
  const d = parseDay(s);
  if (!d) return "";
  const base = `${MONTHS[d.getMonth()]} ${d.getDate()}`;
  const wd = opts.weekday ? `${WEEKDAYS[d.getDay()]}, ` : "";
  const yr = opts.year ? `, ${d.getFullYear()}` : "";
  return wd + base + yr;
}

export function formatRange(start: string, end: string): string {
  const a = parseDay(start);
  const b = parseDay(end);
  if (!a) return "No dates yet";
  const showYear = a.getFullYear() !== new Date().getFullYear();
  if (!b || start === end) return formatDay(start, { year: showYear });
  if (a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth()) {
    return `${MONTHS[a.getMonth()]} ${a.getDate()} – ${b.getDate()}${showYear ? `, ${a.getFullYear()}` : ""}`;
  }
  const yearB = b.getFullYear() !== new Date().getFullYear() || a.getFullYear() !== b.getFullYear();
  return `${formatDay(start, { year: a.getFullYear() !== b.getFullYear() })} – ${formatDay(end, { year: yearB })}`;
}

export function formatTime(t: string): string {
  if (!/^\d{2}:\d{2}$/.test(t)) return "";
  const [h, m] = t.split(":").map(Number);
  const suffix = h >= 12 ? "pm" : "am";
  const hh = h % 12 === 0 ? 12 : h % 12;
  return m === 0 ? `${hh}${suffix}` : `${hh}:${String(m).padStart(2, "0")}${suffix}`;
}

export type TripPhase = "upcoming" | "now" | "past" | "undated";

export function tripPhase(start: string, end: string): TripPhase {
  if (!parseDay(start)) return "undated";
  const t = today();
  const last = parseDay(end) ? end : start;
  if (t < start) return "upcoming";
  if (t > last) return "past";
  return "now";
}

export function countdownLabel(start: string, end: string): string {
  const phase = tripPhase(start, end);
  if (phase === "undated") return "Someday";
  if (phase === "now") {
    const day = daysBetween(start, today()) + 1;
    return `Day ${day}`;
  }
  if (phase === "past") return "Memories";
  const n = daysBetween(today(), start);
  if (n === 1) return "Tomorrow";
  if (n < 14) return `In ${n} days`;
  if (n < 60) return `In ${Math.round(n / 7)} weeks`;
  return `In ${Math.round(n / 30)} months`;
}

export function tripLength(start: string, end: string): number {
  if (!parseDay(start)) return 0;
  return (parseDay(end) ? daysBetween(start, end) : 0) + 1;
}

export function timeAgo(date: Date | undefined): string {
  if (!date) return "just now";
  const s = Math.max(0, (Date.now() - date.getTime()) / 1000);
  if (s < 45) return "just now";
  if (s < 3600) return `${Math.round(s / 60)}m`;
  if (s < 86400) return `${Math.round(s / 3600)}h`;
  if (s < 604800) return `${Math.round(s / 86400)}d`;
  return `${MONTHS[date.getMonth()]} ${date.getDate()}`;
}
