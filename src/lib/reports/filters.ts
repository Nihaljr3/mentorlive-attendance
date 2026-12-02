import { z } from "zod";

// Report filters, read from the URL. Shared by the page and the Excel export.

export const REPORTS = [
  { key: "daily", label: "Daily attendance" },
  { key: "monthly", label: "Monthly attendance" },
  { key: "late_early", label: "Late & early departures" },
  { key: "leave", label: "Leave report" },
  { key: "payroll", label: "Payroll summary" },
] as const;
export type ReportKey = (typeof REPORTS)[number]["key"];

export const ATTENDANCE_STATUSES = ["present", "late", "absent", "pending", "incomplete", "on_leave", "on_duty"] as const;
export const LEAVE_STATUSES = ["pending", "approved", "rejected", "cancelled"] as const;

const ymd = /^\d{4}-\d{2}-\d{2}$/;
const ym = /^\d{4}-(0[1-9]|1[0-2])$/;

export type Filters = {
  report: ReportKey;
  date: string; // daily
  month: string; // monthly, payroll (YYYY-MM)
  from: string; // late_early, leave
  to: string;
  dept: string | null;
  user: string | null;
  status: string | null;
  hideAdmins: boolean;
};

function addDays(d: string, n: number) {
  return new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
}

/** Parse and clean URL params. Bad values fall back to safe defaults. */
export function parseFilters(sp: Record<string, string | string[] | undefined>, today: string): Filters {
  const get = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const report = (REPORTS.find((r) => r.key === get("r"))?.key ?? "daily") as ReportKey;

  const date = ymd.test(get("date")) && get("date") <= today ? get("date") : today;
  const month = ym.test(get("month")) && get("month") <= today.slice(0, 7) ? get("month") : today.slice(0, 7);

  let to = ymd.test(get("to")) ? get("to") : today;
  let from = ymd.test(get("from")) ? get("from") : addDays(today, -30);
  if (from > to) [from, to] = [to, from];
  if (Date.parse(to) - Date.parse(from) > 366 * 86400000) from = addDays(to, -366);

  const uuid = z.uuid();
  const dept = uuid.safeParse(get("dept")).success ? get("dept") : null;
  const user = uuid.safeParse(get("user")).success ? get("user") : null;
  const allowed: readonly string[] = report === "leave" ? LEAVE_STATUSES : ATTENDANCE_STATUSES;
  const status = allowed.includes(get("status")) ? get("status") : null;

  return { report, date, month, from, to, dept, user, status, hideAdmins: get("admins") === "0" };
}

export function filtersToQuery(f: Filters): string {
  const q = new URLSearchParams({ r: f.report });
  if (f.report === "daily") q.set("date", f.date);
  if (f.report === "monthly" || f.report === "payroll") q.set("month", f.month);
  if (f.report === "late_early" || f.report === "leave") {
    q.set("from", f.from);
    q.set("to", f.to);
  }
  if (f.dept) q.set("dept", f.dept);
  if (f.user) q.set("user", f.user);
  if (f.status) q.set("status", f.status);
  if (f.hideAdmins) q.set("admins", "0");
  return q.toString();
}

export function monthRange(month: string): { from: string; to: string; days: number } {
  const [y, m] = month.split("-").map(Number);
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(days).padStart(2, "0")}`, days };
}
