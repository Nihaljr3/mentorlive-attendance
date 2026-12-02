import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatDate, todayIst } from "@/lib/dates";
import { STATUS_LABEL, formatTimeIst, type DayStatus } from "@/lib/attendance";
import { PageHeader } from "@/components/ui/page-header";
import { KpiCard } from "@/components/ui/kpi-card";
import { ChartContainer } from "@/components/ui/chart-container";
import { StatusBadge } from "@/components/ui/status-badge";
import { buttonSecondary, cardClass, inputClass } from "@/components/ui/styles";
import { IconAlert, IconCalendar, IconCheck, IconClock, IconLeave, IconRefresh, IconUserOff, IconUsers } from "@/components/icons";
import { setAbsent } from "./actions";
import { AbsentButton, AutoRefresh } from "./dashboard-client";
import { AttendanceTable, type OverviewRow } from "./attendance-table";
import type { DeptRow, LateDay, TrendDay } from "./overview-charts";
import { SplitChart } from "./split-chart";
import { DepartmentChart, LateChart, TrendChart } from "./lazy-charts";
import { C } from "./chart-colors";

export const metadata: Metadata = { title: "Overview · MENTORLIVE Attendance" };

type Row = {
  user_id: string;
  employee_code: string;
  full_name: string;
  account_type: "admin" | "employee";
  department: string | null;
  expected: boolean;
  status: string | null;
  first_check_in_at: string | null;
  last_check_out_at: string | null;
  is_late: boolean;
  is_early_departure: boolean;
  worked_minutes: number | null;
  in_distance_m: number | null;
  in_accuracy_m: number | null;
  in_latitude: number | null;
  in_longitude: number | null;
};

type ActionRow = {
  user_id: string;
  employee_code: string;
  full_name: string;
  work_date: string;
  status: "pending" | "incomplete";
};

type ReportDay = { work_date: string; working_day: boolean; status: string; is_late: boolean };

const TREND_DAYS = 14;

function addDays(d: string, n: number) {
  return new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
}

export default async function AdminHome({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const me = await requireAdmin();
  const today = todayIst();
  const { date: raw } = await searchParams;
  const date = raw && /^\d{4}-\d{2}-\d{2}$/.test(raw) && raw <= today ? raw : today;
  const isToday = date === today;

  const supabase = await createClient();
  const [{ data: rows, error }, { data: actions }, { data: holiday }, { data: trend }, { data: tracking }] = await Promise.all([
    supabase.rpc("admin_day_overview", { p_date: date }),
    supabase.rpc("admin_needs_action"),
    supabase.from("holidays").select("name").eq("holiday_date", date).maybeSingle(),
    supabase.rpc("admin_report_days", { p_from: addDays(today, -(TREND_DAYS - 1)), p_to: today }),
    supabase.from("settings").select("attendance_start_date").single(),
  ]);
  const trackedFrom = (tracking?.attendance_start_date as string | null) ?? null;
  const beforeTracking = Boolean(trackedFrom && date < trackedFrom);
  if (error) throw new Error(error.message);

  const people = (rows ?? []) as Row[];
  const needs = (actions ?? []) as ActionRow[];

  // --- Figures for the selected day. Every expected person is in exactly ONE of
  //     present / on leave / absent / not checked in, so the four always add up.
  const expected = people.filter((p) => p.expected);
  const inNow = expected.filter((p) => p.status === "incomplete").length;
  const out = expected.filter((p) => p.status === "present" || p.status === "late").length;
  // On duty (approved work away from the office) counts as present.
  const onDuty = expected.filter((p) => p.status === "on_duty").length;
  const present = inNow + out + onDuty;
  const onLeave = expected.filter((p) => p.status === "on_leave" || p.status === "half_day_leave").length;
  const absent = expected.filter((p) => p.status === "absent").length;
  const notIn = expected.filter((p) => p.status === "pending").length;
  const late = expected.filter((p) => p.is_late).length;
  const early = expected.filter((p) => p.is_early_departure).length;

  // --- Table rows
  const tableRows: OverviewRow[] = people.map((p) => ({
    userId: p.user_id,
    code: p.employee_code,
    name: p.full_name,
    isAdmin: p.account_type === "admin",
    department: p.department,
    status: p.status,
    firstIn: p.first_check_in_at,
    lastOut: p.last_check_out_at,
    isLate: p.is_late,
    isEarly: p.is_early_departure,
    workedMinutes: p.worked_minutes,
    distance: p.in_distance_m,
    accuracy: p.in_accuracy_m,
    lat: p.in_latitude,
    lng: p.in_longitude,
  }));

  // --- Trend charts: one bar / point per working day, each person-day counted once
  const byDay = new Map<string, TrendDay & { date: string }>();
  for (const r of (trend ?? []) as ReportDay[]) {
    if (!r.working_day || r.status === "holiday" || r.status === "weekly_off" || r.status === "not_yet") continue;
    const d =
      byDay.get(r.work_date) ??
      {
        date: r.work_date,
        label: new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${r.work_date}T00:00:00Z`)),
        onTime: 0,
        late: 0,
        leave: 0,
        absent: 0,
        open: 0,
      };
    const attended = r.status === "present" || r.status === "late" || r.status === "incomplete" || r.status === "on_duty";
    if (attended) {
      if (r.is_late) d.late++;
      else d.onTime++;
    } else if (r.status === "on_leave" || r.status === "half_day_leave") d.leave++;
    else if (r.status === "absent") d.absent++;
    else d.open++;
    byDay.set(r.work_date, d);
  }
  const days = [...byDay.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
  const trendData: TrendDay[] = days;
  const lateData: LateDay[] = days.map((d) => ({ label: d.label, late: d.late }));

  const split = [
    { name: "Present", value: present, color: C.onTime },
    { name: "On leave", value: onLeave, color: C.leave },
    { name: "Absent", value: absent, color: C.absent },
    { name: "Not checked in", value: notIn, color: C.open },
  ];

  const deptMap = new Map<string, DeptRow>();
  for (const p of expected) {
    const name = p.department ?? (p.account_type === "admin" ? "Administration" : "No department");
    const d = deptMap.get(name) ?? { name, present: 0, leave: 0, absent: 0, open: 0 };
    if (p.status === "incomplete" || p.status === "present" || p.status === "late" || p.status === "on_duty") d.present++;
    else if (p.status === "on_leave" || p.status === "half_day_leave") d.leave++;
    else if (p.status === "absent") d.absent++;
    else d.open++;
    deptMap.set(name, d);
  }
  const deptData = [...deptMap.values()].sort((a, b) => a.name.localeCompare(b.name));

  const refreshed = formatTimeIst(new Date().toISOString());

  return (
    <div>
      {isToday ? <AutoRefresh /> : null}

      <PageHeader
        title="Overview"
        description={
          <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="inline-flex items-center gap-1">
              <IconCalendar className="h-4 w-4" /> {isToday ? "Today, " : ""}
              {formatDate(date)}
            </span>
            <span aria-hidden className="hidden sm:inline">·</span>
            <span className="inline-flex items-center gap-1">
              <IconRefresh className="h-4 w-4" /> Updated {refreshed} IST{isToday ? " (refreshes every minute)" : ""}
            </span>
          </span>
        }
        actions={
          <form method="get" className="flex items-center gap-2">
            <label className="sr-only" htmlFor="ov-date">
              Date
            </label>
            <input id="ov-date" type="date" name="date" defaultValue={date} max={today} className={`${inputClass} w-40`} />
            <button type="submit" className={buttonSecondary}>
              Show
            </button>
            {!isToday ? (
              <Link href="/admin" className={buttonSecondary}>
                Today
              </Link>
            ) : null}
          </form>
        }
      />

      {holiday || !expected.length ? (
        <p className={`${cardClass} mb-6 flex items-center gap-3 p-4 text-sm text-ink`}>
          <IconCalendar className="h-5 w-5 text-brand" />
          {holiday
            ? `Holiday: ${holiday.name}. No one is expected to work.`
            : beforeTracking && trackedFrom
              ? `Attendance is tracked from ${formatDate(trackedFrom)}. Earlier days are not counted.`
              : "Weekly off. No one is expected to work on this day."}
        </p>
      ) : (
        <section aria-label="Attendance figures" className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
          <KpiCard label="Present" value={present} icon={<IconUsers />} tone="brand" hint={`of ${expected.length} expected${onDuty ? ` · ${onDuty} on duty` : ""}`} />
          <KpiCard label="Checked in" value={inNow} icon={<IconClock />} tone="success" hint={isToday ? "Currently working" : "No check-out recorded"} />
          <KpiCard label="Checked out" value={out} icon={<IconCheck />} tone="success" hint="Day completed" />
          <KpiCard label="Late arrivals" value={late} icon={<IconAlert />} tone="warning" hint="Of those present" />
          <KpiCard label="Early departures" value={early} icon={<IconClock />} tone="neutral" hint="Below required hours" />
          <KpiCard label="Not checked in" value={notIn} icon={<IconUsers />} tone="neutral" hint={isToday ? "Not in yet" : "Awaiting HR"} />
          <KpiCard label="On leave" value={onLeave} icon={<IconLeave />} tone="brand" hint="Approved leave" />
          <KpiCard label="Absent" value={absent} icon={<IconUserOff />} tone="danger" hint="Confirmed by HR" />
        </section>
      )}

      <AttendanceTable rows={tableRows} date={date} isToday={isToday} meId={me.id} setAbsent={setAbsent} />

      {needs.length ? (
        <section className={`${cardClass} mt-6`} aria-labelledby="needs-heading">
          <div className="flex items-center justify-between gap-2 border-b border-line p-4 sm:p-5">
            <div>
              <h2 id="needs-heading" className="text-base font-semibold text-ink">
                Needs action
              </h2>
              <p className="mt-0.5 text-sm text-ink-muted">
                Last 30 days. Confirm Pending days as absent if the person did not work. Incomplete days wait for a correction request.
              </p>
            </div>
            <StatusBadge tone="warning">{needs.length}</StatusBadge>
          </div>
          <ul className="max-h-96 divide-y divide-line overflow-y-auto">
            {needs.map((n) => (
              <li key={`${n.user_id}-${n.work_date}`} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-sm sm:px-5">
                <span className="w-28 font-medium text-ink">{formatDate(n.work_date)}</span>
                <span className="min-w-0 flex-1 truncate text-ink">
                  {n.full_name} <span className="text-ink-muted">{n.employee_code}</span>
                </span>
                <StatusBadge tone="warning">{STATUS_LABEL[n.status as DayStatus]}</StatusBadge>
                {n.status === "pending" && n.user_id !== me.id ? (
                  <AbsentButton action={setAbsent} userId={n.user_id} date={n.work_date} absent name={n.full_name} />
                ) : (
                  <span className="w-28 text-right text-xs text-ink-muted">{n.user_id === me.id ? "Other admin" : "Awaiting correction"}</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <div className="lg:col-span-2">
          <ChartContainer
            title="Attendance trend"
            description={`Each working day of the last ${TREND_DAYS} days, by outcome.`}
            hasData={trendData.length > 0}
            footnote="Unresolved = no check-in and not yet confirmed absent."
          >
            <TrendChart data={trendData} />
          </ChartContainer>
        </div>
        <ChartContainer title="Present versus absent" description={`${isToday ? "Today" : formatDate(date)}, everyone expected to work.`} hasData={expected.length > 0}>
          <SplitChart data={split} />
        </ChartContainer>
        <ChartContainer title="Late arrival trend" description="Late check-ins per working day." hasData={lateData.length > 0}>
          <LateChart data={lateData} />
        </ChartContainer>
        <div className="lg:col-span-2">
          <ChartContainer
            title="Attendance by department"
            description={`${isToday ? "Today" : formatDate(date)}, people expected to work.`}
            hasData={deptData.length > 0}
          >
            <DepartmentChart data={deptData} />
          </ChartContainer>
        </div>
      </div>
    </div>
  );
}
