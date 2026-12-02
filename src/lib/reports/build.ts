import "server-only";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/dates";
import { STATUS_LABEL, formatTimeIst, type DayStatus } from "@/lib/attendance";
import { REPORTS, monthRange, type Filters } from "./filters";

// Builds every report as plain columns + rows, used both on screen and for Excel.
// Data is read through the admin's own session (admin-only database functions / RLS).

export type Cell = string | number | null;
export type Sheet = { name: string; columns: string[]; rows: Cell[][] };
export type Report = {
  title: string;
  period: string;
  filterText: string;
  fileName: string;
  sheets: Sheet[]; // first sheet is shown on screen
  notes: string[];
};

type DayRow = {
  user_id: string;
  employee_code: string;
  full_name: string;
  account_type: "admin" | "employee";
  department_id: string | null;
  department: string | null;
  work_date: string;
  working_day: boolean;
  holiday: string | null;
  status: string;
  first_check_in_at: string | null;
  last_check_out_at: string | null;
  is_late: boolean;
  is_early_departure: boolean;
  worked_minutes: number | null;
  leave_type: string | null;
  leave_paid: boolean | null;
  leave_fraction: number | null;
};

const hours = (m: number | null | undefined) => (m == null ? null : Math.round((m / 60) * 100) / 100);
const statusLabel = (s: string) =>
  STATUS_LABEL[s as DayStatus] ?? (s === "not_yet" ? "Not checked in yet" : s);
const who = (r: { account_type: string }) => (r.account_type === "admin" ? "Admin" : "Employee");

async function dayRows(f: Filters, from: string, to: string): Promise<DayRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_report_days", { p_from: from, p_to: to });
  if (error) throw new Error(error.message);
  return ((data ?? []) as DayRow[]).filter(
    (r) => (!f.dept || r.department_id === f.dept) && (!f.user || r.user_id === f.user) && (!f.hideAdmins || r.account_type !== "admin"),
  );
}

type PersonKey = Pick<DayRow, "user_id" | "employee_code" | "full_name" | "account_type" | "department">;
function byPerson(rows: DayRow[]) {
  const map = new Map<string, { p: PersonKey; days: DayRow[] }>();
  for (const r of rows) {
    if (!map.has(r.user_id)) map.set(r.user_id, { p: r, days: [] });
    map.get(r.user_id)!.days.push(r);
  }
  return [...map.values()];
}

async function filterText(f: Filters) {
  const supabase = await createClient();
  const parts: string[] = [];
  if (f.dept) {
    const { data } = await supabase.from("departments").select("name").eq("id", f.dept).maybeSingle();
    parts.push(`Department: ${data?.name ?? "?"}`);
  }
  if (f.user) {
    const { data } = await supabase.from("profiles").select("full_name, employee_code").eq("id", f.user).maybeSingle();
    parts.push(`Person: ${data ? `${data.full_name} (${data.employee_code})` : "?"}`);
  }
  if (f.status) parts.push(`Status: ${f.status}`);
  if (f.hideAdmins) parts.push("Admins hidden");
  return parts.join(" · ") || "All";
}

function monthLabel(month: string) {
  const [y, m] = month.split("-").map(Number);
  return new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, 1)));
}

export async function buildReport(f: Filters): Promise<Report> {
  const title = REPORTS.find((r) => r.key === f.report)!.label;
  const ft = await filterText(f);

  switch (f.report) {
    case "daily": {
      let rows = (await dayRows(f, f.date, f.date)).filter((r) => r.working_day || r.first_check_in_at);
      if (f.status) rows = rows.filter((r) => r.status === f.status);
      return {
        title,
        period: formatDate(f.date),
        filterText: ft,
        fileName: `MENTORLIVE_Daily_${f.date}.xlsx`,
        notes: rows.length ? [] : ["Nobody was expected to work on this day (holiday or weekly off), or no one matches the filters."],
        sheets: [
          {
            name: "Daily",
            columns: ["Code", "Name", "Role", "Department", "Status", "First in", "Last out", "Hours", "Late", "Left early", "Leave"],
            rows: rows.map((r) => [
              r.employee_code,
              r.full_name,
              who(r),
              r.department,
              statusLabel(r.status),
              r.first_check_in_at ? formatTimeIst(r.first_check_in_at) : null,
              r.last_check_out_at ? formatTimeIst(r.last_check_out_at) : null,
              hours(r.worked_minutes),
              r.is_late ? "Yes" : "",
              r.is_early_departure ? "Yes" : "",
              r.leave_type ? `${r.leave_type}${r.leave_fraction === 0.5 ? " (half)" : ""}` : "",
            ]),
          },
        ],
      };
    }

    case "monthly":
    case "payroll": {
      const { from, to, days } = monthRange(f.month);
      const people = byPerson(await dayRows(f, from, to));
      const count = (ds: DayRow[], pred: (d: DayRow) => boolean) => ds.filter(pred).length;
      const sum = (ds: DayRow[], fn: (d: DayRow) => number) => ds.reduce((a, d) => a + fn(d), 0);

      if (f.report === "monthly") {
        const letter = (d: DayRow) =>
          d.status === "present" ? "P" : d.status === "late" ? "L" : d.status === "absent" ? "A" : d.status === "pending" ? "?"
          : d.status === "incomplete" ? "I" : d.status === "on_leave" ? "LV" : d.status === "on_duty" ? "OD" : d.status === "holiday" ? "H"
          : d.status === "weekly_off" ? "W" : d.status === "not_yet" ? "" : d.status;
        return {
          title,
          period: monthLabel(f.month),
          filterText: ft,
          fileName: `MENTORLIVE_Monthly_${f.month}.xlsx`,
          notes: ["Grid letters: P present, L late, A absent, ? pending, I incomplete, LV leave, OD on duty, H holiday, W weekly off."],
          sheets: [
            {
              name: "Summary",
              columns: ["Code", "Name", "Role", "Department", "Working days", "Present", "On duty", "Late", "Left early", "Absent", "Pending", "Incomplete", "Leave days", "Hours"],
              rows: people.map(({ p, days: ds }) => [
                p.employee_code,
                p.full_name,
                who(p),
                p.department,
                count(ds, (d) => d.working_day),
                count(ds, (d) => d.status === "present" || d.status === "late"),
                count(ds, (d) => d.status === "on_duty"),
                count(ds, (d) => d.is_late),
                count(ds, (d) => d.is_early_departure),
                count(ds, (d) => d.status === "absent"),
                count(ds, (d) => d.status === "pending"),
                count(ds, (d) => d.status === "incomplete"),
                sum(ds, (d) => Number(d.leave_fraction ?? 0)),
                hours(sum(ds, (d) => d.worked_minutes ?? 0)),
              ]),
            },
            {
              name: "Day grid",
              columns: ["Code", "Name", ...Array.from({ length: days }, (_, i) => String(i + 1))],
              rows: people.map(({ p, days: ds }) => {
                const byDate = new Map(ds.map((d) => [Number(d.work_date.slice(8, 10)), letter(d)]));
                return [p.employee_code, p.full_name, ...Array.from({ length: days }, (_, i) => byDate.get(i + 1) ?? "")];
              }),
            },
          ],
        };
      }

      // payroll
      const resolveTotal = people.reduce((a, { days: ds }) => a + count(ds, (d) => d.status === "pending" || d.status === "incomplete"), 0);
      return {
        title,
        period: monthLabel(f.month),
        filterText: ft,
        fileName: `MENTORLIVE_Payroll_${f.month}.xlsx`,
        notes: [
          "Late deduction: every 3 lates in the month = 0.5 day (3–5 = 0.5, 6–8 = 1, …). Leftover lates do not carry over.",
          ...(resolveTotal
            ? [`${resolveTotal} day(s) are still Pending or Incomplete and are NOT deducted. Resolve them (mark absent / approve corrections) before running pay.`]
            : []),
        ],
        sheets: [
          {
            name: "Payroll",
            columns: ["Code", "Name", "Role", "Department", "Working days", "Days worked", "Of which on duty", "Paid leave", "Unpaid leave", "Absent", "Lates", "Late deduction (days)", "To resolve", "Hours"],
            rows: people.map(({ p, days: ds }) => {
              const lates = count(ds, (d) => d.is_late);
              return [
                p.employee_code,
                p.full_name,
                who(p),
                p.department,
                count(ds, (d) => d.working_day),
                count(ds, (d) => d.status === "present" || d.status === "late" || d.status === "on_duty"),
                count(ds, (d) => d.status === "on_duty"),
                sum(ds, (d) => (d.leave_paid ? Number(d.leave_fraction ?? 0) : 0)),
                sum(ds, (d) => (d.leave_paid === false ? Number(d.leave_fraction ?? 0) : 0)),
                count(ds, (d) => d.status === "absent"),
                lates,
                Math.floor(lates / 3) * 0.5,
                count(ds, (d) => d.status === "pending" || d.status === "incomplete"),
                hours(sum(ds, (d) => d.worked_minutes ?? 0)),
              ];
            }),
          },
        ],
      };
    }

    case "late_early": {
      const rows = (await dayRows(f, f.from, f.to)).filter((r) => r.is_late || r.is_early_departure);
      return {
        title,
        period: `${formatDate(f.from)} – ${formatDate(f.to)}`,
        filterText: ft,
        fileName: `MENTORLIVE_Late_Early_${f.from}_to_${f.to}.xlsx`,
        notes: [],
        sheets: [
          {
            name: "Late & early",
            columns: ["Date", "Code", "Name", "Department", "Late", "Left early", "First in", "Last out", "Hours"],
            rows: rows.map((r) => [
              r.work_date,
              r.employee_code,
              r.full_name,
              r.department,
              r.is_late ? "Yes" : "",
              r.is_early_departure ? "Yes" : "",
              r.first_check_in_at ? formatTimeIst(r.first_check_in_at) : null,
              r.last_check_out_at ? formatTimeIst(r.last_check_out_at) : null,
              hours(r.worked_minutes),
            ]),
          },
        ],
      };
    }

    case "leave": {
      const supabase = await createClient();
      let q = supabase
        .from("leave_requests")
        .select(
          "start_date, end_date, days, is_half_day, half_day_session, status, reason, decided_at, decision_note, " +
            "person:profiles!leave_requests_user_id_fkey(id, employee_code, full_name, account_type, department_id), " +
            "decider:profiles!leave_requests_decided_by_fkey(full_name), leave_types(name)",
        )
        .lte("start_date", f.to)
        .gte("end_date", f.from)
        .order("start_date");
      if (f.status) q = q.eq("status", f.status);
      if (f.user) q = q.eq("user_id", f.user);
      const { data, error } = await q;
      if (error) throw new Error(error.message);
      type L = {
        start_date: string; end_date: string; days: number; is_half_day: boolean; half_day_session: string | null;
        status: string; reason: string; decided_at: string | null; decision_note: string | null;
        person: { id: string; employee_code: string; full_name: string; account_type: string; department_id: string | null };
        decider: { full_name: string } | null; leave_types: { name: string };
      };
      const rows = ((data ?? []) as unknown as L[]).filter(
        (r) => (!f.dept || r.person.department_id === f.dept) && (!f.hideAdmins || r.person.account_type !== "admin"),
      );

      const year = Number(f.to.slice(0, 4));
      let bq = supabase
        .from("leave_balance_summary")
        .select("user_id, leave_type_name, entitled_days, carried_over_days, used_days, pending_days, remaining_days, profiles!inner(employee_code, full_name, account_type, department_id)")
        .eq("leave_year", year);
      if (f.user) bq = bq.eq("user_id", f.user);
      const { data: bal } = await bq;
      type B = {
        leave_type_name: string; entitled_days: number; carried_over_days: number; used_days: number; pending_days: number; remaining_days: number;
        profiles: { employee_code: string; full_name: string; account_type: string; department_id: string | null };
      };
      const balances = ((bal ?? []) as unknown as B[])
        .filter((b) => (!f.dept || b.profiles.department_id === f.dept) && (!f.hideAdmins || b.profiles.account_type !== "admin"))
        .sort((a, b) => a.profiles.employee_code.localeCompare(b.profiles.employee_code));

      return {
        title,
        period: `${formatDate(f.from)} – ${formatDate(f.to)}`,
        filterText: ft,
        fileName: `MENTORLIVE_Leave_${f.from}_to_${f.to}.xlsx`,
        notes: [],
        sheets: [
          {
            name: "Leave requests",
            columns: ["Code", "Name", "Type", "From", "To", "Days", "Half day", "Status", "Decided by", "Decided on", "Reason", "Note"],
            rows: rows.map((r) => [
              r.person.employee_code,
              r.person.full_name,
              r.leave_types.name,
              r.start_date,
              r.end_date,
              Number(r.days),
              r.is_half_day ? r.half_day_session : "",
              r.status,
              r.decider?.full_name ?? "",
              r.decided_at ? r.decided_at.slice(0, 10) : "",
              r.reason,
              r.decision_note ?? "",
            ]),
          },
          {
            name: `Balances ${year}`,
            columns: ["Code", "Name", "Type", "Entitled", "Carried over", "Used", "Pending", "Remaining"],
            rows: balances.map((b) => [
              b.profiles.employee_code,
              b.profiles.full_name,
              b.leave_type_name,
              Number(b.entitled_days),
              Number(b.carried_over_days),
              Number(b.used_days),
              Number(b.pending_days),
              Number(b.remaining_days),
            ]),
          },
        ],
      };
    }
  }
}
