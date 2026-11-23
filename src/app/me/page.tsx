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
import { IconCalendar } from "@/components/icons";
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

  const [{ data: s }, { data: holiday }, { data: days }, { data: leaveToday }] = await Promise.all([
    supabase
      .from("settings")
      .select("check_in_opens_at, late_after, lunch_end, required_work_minutes, geofence_radius_m, gps_max_accuracy_m, working_weekdays")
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
  ]);
  if (!s) throw new Error("Settings not available");

  const all = (days ?? []) as Day[];
  const todayRow = all.find((d) => d.work_date === today);
  let events: PunchEvent[] = [];
  if (todayRow) {
    const { data: ev } = await supabase
      .from("attendance_events")
      .select("event_type, occurred_at")
      .eq("attendance_day_id", todayRow.id)
      .order("occurred_at");
    events = (ev ?? []).map((e) => ({ type: e.event_type as PunchEvent["type"], at: e.occurred_at as string }));
  }

  const fullLeave = (leaveToday ?? []).some((l) => !l.is_half_day);
  const half = (leaveToday ?? []).find((l) => l.is_half_day)?.half_day_session as "morning" | "afternoon" | undefined;

  const closedReason = holiday
    ? `Holiday: ${holiday.name}`
    : !(s.working_weekdays as number[]).includes(isoDow)
      ? `${WEEKDAY_NAMES[isoDow]}: weekly off`
      : fullLeave
        ? "On approved leave today"
        : null;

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
      />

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
