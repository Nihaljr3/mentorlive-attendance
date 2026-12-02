import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatDate, hhmm, todayIst } from "@/lib/dates";
import { formatMinutes, formatTimeIst, type PunchEvent } from "@/lib/attendance";
import { PageHeader } from "@/components/ui/page-header";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/states";
import { AttendanceBadge, StatusBadge } from "@/components/ui/status-badge";
import { cardClass } from "@/components/ui/styles";
import { IconAlert, IconBuilding, IconCalendar, IconCheck, IconLeave } from "@/components/icons";
import { KpiCard } from "@/components/ui/kpi-card";
import { lateDeduction } from "@/lib/month-summary";
import { hm } from "@/lib/on-duty";
import { RequestMenu } from "./request-menu";
import { PunchCard } from "./punch-card";

export const metadata: Metadata = { title: "My attendance · MENTORLIVE Attendance" };

const WEEKDAY_NAMES = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

type Day = {
  id: string;
  work_date: string;
  status: string;
  first_check_in_at: string | null;
  last_check_out_at: string | null;
  is_late: boolean;
  is_early_departure: boolean;
  worked_minutes: number | null;
};

export default async function MyAttendance() {
  const user = await requireUser();
  const supabase = await createClient();
  const today = todayIst();
  const isoDow = ((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;
  const since = new Date(Date.parse(`${today}T00:00:00Z`) - 30 * 86400000).toISOString().slice(0, 10);

  const monthStart = `${today.slice(0, 7)}-01`;
  // One round of parallel queries. The 30-day history always covers this month
  // (a month starts at most 30 days ago), and today's punches are read by date,
  // so nothing waits for another query.
  const [{ data: s }, { data: holiday }, { data: days }, { data: leaveToday }, { data: dutyToday }, { data: ev }, { data: balances }] = await Promise.all([
    supabase
      .from("settings")
      .select("check_in_opens_at, late_after, lunch_end, required_work_minutes, geofence_radius_m, gps_max_accuracy_m, working_weekdays, lates_per_half_day_deduction, attendance_start_date")
      .single(),
    supabase.from("holidays").select("name").eq("holiday_date", today).maybeSingle(),
    supabase
      .from("attendance_days")
      .select("id, work_date, status, first_check_in_at, last_check_out_at, is_late, is_early_departure, worked_minutes")
      .eq("user_id", user.id) // RLS also limits to own rows
      .gte("work_date", since)
      .order("work_date", { ascending: false }),
    supabase
      .from("leave_requests")
      .select("is_half_day, half_day_session")
      .eq("user_id", user.id)
      .eq("status", "approved")
      .lte("start_date", today)
      .gte("end_date", today),
    supabase
      .from("on_duty_requests")
      .select("unit, start_time, end_time, on_duty_types(name)")
      .eq("user_id", user.id)
      .eq("status", "approved")
      .lte("start_date", today)
      .gte("end_date", today),
    supabase
      .from("attendance_events")
      .select("event_type, occurred_at, attendance_days!inner(work_date)")
      .eq("user_id", user.id)
      .eq("attendance_days.work_date", today)
      .order("occurred_at"),
    supabase.from("leave_balance_summary").select("remaining_days").eq("user_id", user.id).eq("leave_year", Number(today.slice(0, 4))),
  ]);
  if (!s) throw new Error("Settings not available");

  const all = (days ?? []) as Day[];
  const todayRow = all.find((d) => d.work_date === today);
  const events: PunchEvent[] = (ev ?? []).map((e) => ({ type: e.event_type as PunchEvent["type"], at: e.occurred_at as string }));

  const fullLeave = (leaveToday ?? []).some((l) => !l.is_half_day);
  const half = (leaveToday ?? []).find((l) => l.is_half_day)?.half_day_session as "morning" | "afternoon" | undefined;
  type DutyToday = { unit: "days" | "hours"; start_time: string | null; end_time: string | null; on_duty_types: { name: string } | null };
  const duties = (dutyToday ?? []) as unknown as DutyToday[];
  const fullDuty = duties.find((d) => d.unit === "days");
  const dutyHours = duties.filter((d) => d.unit === "hours");
  const dutyNote = fullDuty
    ? `On duty today (${fullDuty.on_duty_types?.name ?? "approved"}). Check-in is optional.`
    : dutyHours.length
      ? `On duty ${dutyHours.map((d) => `${hm(d.start_time)}–${hm(d.end_time)}`).join(", ")}. These hours count toward today.`
      : null;

  const closedReason = holiday
    ? `Holiday: ${holiday.name}`
    : !(s.working_weekdays as number[]).includes(isoDow)
      ? `${WEEKDAY_NAMES[isoDow]}: weekly off`
      : fullLeave
        ? "On approved leave today"
        : null;

  // My month: only days on or after the tracking start count.
  const trackedFrom = (s.attendance_start_date as string | null) ?? null;
  const month = all.filter((d) => d.work_date >= monthStart && d.work_date <= today && (!trackedFrom || d.work_date >= trackedFrom));
  const daysIn = month.filter((d) => d.first_check_in_at || d.status === "on_duty").length;
  const lates = month.filter((d) => d.is_late).length;
  const per = Number(s.lates_per_half_day_deduction) || 3;
  const deduction = lateDeduction(lates, per);
  const leaveLeft = (balances ?? []).reduce((sum, b) => sum + Number(b.remaining_days ?? 0), 0);
  const monthName = new Intl.DateTimeFormat("en-IN", { month: "long", timeZone: "UTC" }).format(new Date(`${monthStart}T00:00:00Z`));

  const history = all.filter((d) => d.work_date !== today && d.work_date <= today);

  const columns: Column<Day>[] = [
    { key: "date", header: "Date", cell: (d) => <span className="whitespace-nowrap font-medium text-ink">{formatDate(d.work_date)}</span> },
    { key: "status", header: "Status", cell: (d) => <AttendanceBadge status={d.status} /> },
    { key: "in", header: "Check-in", cell: (d) => formatTimeIst(d.first_check_in_at) },
    { key: "out", header: "Check-out", cell: (d) => formatTimeIst(d.last_check_out_at) },
    { key: "hours", header: "Worked", cell: (d) => formatMinutes(d.worked_minutes) },
    {
      key: "notes",
      header: "Notes",
      cell: (d) => (
        <div className="flex flex-wrap gap-1">
          {d.is_late && d.status !== "late" ? <StatusBadge tone="warning">Late</StatusBadge> : null}
          {d.is_early_departure ? <StatusBadge tone="neutral">Left early</StatusBadge> : null}
          {d.status === "incomplete" ? (
            <Link href="/me/requests?tab=correction" className="text-xs font-semibold text-brand hover:underline">
              Request correction
            </Link>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="My attendance"
        description={
          <span className="inline-flex flex-wrap items-center gap-x-2">
            <IconCalendar className="h-4 w-4" /> {formatDate(today)}
            {half ? <span>· Half-day leave ({half})</span> : null}
          </span>
        }
        actions={<RequestMenu />}
      />

      {dutyNote ? (
        <p className="mb-4 flex items-start gap-2 rounded-lg bg-brand-soft/60 px-3 py-2.5 text-sm text-ink" role="status">
          <IconBuilding className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
          {dutyNote}
        </p>
      ) : null}

      <PunchCard
        events={events}
        isLate={Boolean(todayRow?.is_late)}
        isEarly={Boolean(todayRow?.is_early_departure)}
        requiredMinutes={half ? Math.floor(s.required_work_minutes / 2) : s.required_work_minutes}
        opensAt={hhmm(s.check_in_opens_at)}
        lateAfter={half === "morning" ? hhmm(s.lunch_end) : hhmm(s.late_after)}
        radiusM={s.geofence_radius_m}
        gpsLimitM={s.gps_max_accuracy_m ?? 50}
        closedReason={closedReason}
        // Server component: renders once per request, so reading the clock here is intended.
        // eslint-disable-next-line react-hooks/purity
        serverNow={Date.now()}
      />

      <section aria-labelledby="month-heading" className="mt-6">
        <h2 id="month-heading" className="mb-3 text-base font-semibold text-ink">
          My {monthName}
          {trackedFrom && trackedFrom > monthStart ? (
            <span className="ml-2 text-xs font-normal text-ink-muted">from {formatDate(trackedFrom)}</span>
          ) : null}
        </h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <KpiCard label="Days worked" value={daysIn} icon={<IconCheck className="h-5 w-5" />} tone="success" hint="This month, on duty included" />
          <KpiCard
            label="Late check-ins"
            value={lates}
            icon={<IconAlert className="h-5 w-5" />}
            tone={lates ? "warning" : "neutral"}
            hint={deduction.deductedDays ? `${deduction.deductedDays} day${deduction.deductedDays === 1 ? "" : "s"} pay deducted` : "No pay deducted"}
          />
          <KpiCard
            label="Before next deduction"
            value={deduction.untilNext}
            icon={<IconCalendar className="h-5 w-5" />}
            tone={deduction.untilNext === 1 ? "danger" : "brand"}
            hint={`More late ${deduction.untilNext === 1 ? "check-in" : "check-ins"} = half a day`}
          />
          <KpiCard label="Leave left" value={String(Number(leaveLeft.toFixed(1)))} icon={<IconLeave className="h-5 w-5" />} hint={`All types, ${today.slice(0, 4)}`} />
        </div>
      </section>

      <section className={`${cardClass} mt-6 overflow-hidden`} aria-labelledby="history-heading">
        <div className="border-b border-line p-4 sm:p-5">
          <h2 id="history-heading" className="text-base font-semibold text-ink">
            Attendance history
          </h2>
          <p className="mt-0.5 text-sm text-ink-muted">The last 30 days.</p>
        </div>
        <DataTable
          caption="Attendance history"
          columns={columns}
          rows={history}
          rowKey={(d) => d.id}
          empty={<EmptyState icon={<IconCalendar />} title="No earlier records yet" description="Your days appear here after you check in." />}
          renderMobile={(d) => (
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <p className="font-medium text-ink">{formatDate(d.work_date)}</p>
                <AttendanceBadge status={d.status} />
              </div>
              <p className="text-xs text-ink-muted">
                {formatTimeIst(d.first_check_in_at)} – {formatTimeIst(d.last_check_out_at)} · {formatMinutes(d.worked_minutes)}
              </p>
              <div className="flex flex-wrap items-center gap-1">
                {d.is_late && d.status !== "late" ? <StatusBadge tone="warning">Late</StatusBadge> : null}
                {d.is_early_departure ? <StatusBadge tone="neutral">Left early</StatusBadge> : null}
                {d.status === "incomplete" ? (
                  <Link href="/me/requests?tab=correction" className="text-xs font-semibold text-brand hover:underline">
                    Request correction
                  </Link>
                ) : null}
              </div>
            </div>
          )}
        />
      </section>
    </div>
  );
}
