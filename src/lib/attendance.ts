// Shared attendance display helpers (server and browser).

export type DayStatus =
  | "pending"
  | "present"
  | "late"
  | "incomplete"
  | "absent"
  | "on_leave"
  | "half_day_leave"
  | "holiday"
  | "weekly_off"
  | "on_duty";

export const STATUS_LABEL: Record<DayStatus, string> = {
  pending: "Pending",
  present: "Present",
  late: "Late",
  incomplete: "Incomplete",
  absent: "Absent",
  on_leave: "On leave",
  half_day_leave: "Half-day leave",
  holiday: "Holiday",
  weekly_off: "Weekly off",
  on_duty: "On duty",
};

/** 445 -> "7h 25m" */
export function formatMinutes(min: number | null | undefined): string {
  if (min === null || min === undefined) return "—";
  const m = Math.max(0, Math.floor(min));
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
}

/** ISO -> "9:35 am" in IST */
export function formatTimeIst(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
}

export type PunchEvent = { type: "check_in" | "check_out"; at: string };

/** Worked milliseconds from in/out pairs; an open check-in counts up to `nowMs`. */
export function workedMs(events: PunchEvent[], nowMs: number): number {
  let total = 0;
  let openIn: number | null = null;
  for (const e of events) {
    const t = new Date(e.at).getTime();
    if (e.type === "check_in") openIn = t;
    else if (openIn !== null) {
      total += t - openIn;
      openIn = null;
    }
  }
  if (openIn !== null) total += Math.max(0, nowMs - openIn);
  return total;
}
