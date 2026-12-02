import { formatDate } from "@/lib/dates";

// Shared On duty display helpers (server and browser).

export type OnDutyUnit = "days" | "hours";

/** "3 Dec 2026, 10:00–13:00" (hours) or "3 Dec 2026 – 5 Dec 2026" (days). */
export function onDutyWhen(v: { unit: string; start_date: string | null; end_date: string | null; start_time: string | null; end_time: string | null }) {
  if (v.unit === "hours") return `${formatDate(v.start_date)}, ${hm(v.start_time)}–${hm(v.end_time)}`;
  return v.start_date === v.end_date ? formatDate(v.start_date) : `${formatDate(v.start_date)} – ${formatDate(v.end_date)}`;
}

/** "13:30:00" -> "1:30 pm" */
export function hm(t: string | null | undefined): string {
  if (!t) return "—";
  const [h, m] = t.split(":").map(Number);
  const suffix = h >= 12 ? "pm" : "am";
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${suffix}`;
}

/** 90 -> "1h 30m"; days -> "2 days" */
export function onDutyAmount(v: { unit: string; days: number | null; minutes: number | null }) {
  if (v.unit === "hours") {
    const m = Number(v.minutes ?? 0);
    return `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}`;
  }
  const d = Number(v.days ?? 0);
  return `${d} day${d === 1 ? "" : "s"}`;
}
