import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatDate, hhmm, todayIst } from "@/lib/dates";
import { STATUS_LABEL, formatMinutes, formatTimeIst, type DayStatus, type PunchEvent } from "@/lib/attendance";
import { badgeCoral, badgeMuted, badgeSoft, cardClass } from "@/components/ui/styles";
import { PunchCard } from "./punch-card";

export const metadata: Metadata = { title: "My attendance · MENTORLIVE Attendance" };

const WEEKDAY_NAMES = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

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

  const todayRow = (days ?? []).find((d) => d.work_date === today);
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
        ? "On leave today"
        : null;

  const history = (days ?? []).filter((d) => d.work_date !== today && d.work_date <= today);

  return (
    <>
      <div>
        <h1 className="text-2xl font-bold text-brand">My attendance</h1>
        <p className="text-sm text-ink-muted">
          {formatDate(today)}
          {half ? ` · Half-day leave (${half})` : ""}
        </p>
      </div>

      <PunchCard
        events={events}
        isLate={Boolean(todayRow?.is_late)}
        requiredMinutes={half ? Math.floor(s.required_work_minutes / 2) : s.required_work_minutes}
        opensAt={hhmm(s.check_in_opens_at)}
        lateAfter={half === "morning" ? hhmm(s.lunch_end) : hhmm(s.late_after)}
        radiusM={s.geofence_radius_m}
        gpsLimitM={s.gps_max_accuracy_m ?? 50}
        closedReason={closedReason}
        serverNow={Date.now()}
      />

      <section className={cardClass} aria-labelledby="history-heading">
        <h2 id="history-heading" className="mb-3 text-lg font-semibold text-brand">
          Last 30 days
        </h2>
        {history.length ? (
          <ul className="divide-y divide-line">
            {history.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5 text-sm">
                <span className="w-28 font-medium text-ink">{formatDate(d.work_date)}</span>
                <span className="flex flex-wrap gap-1">
                  <span className={d.status === "incomplete" || d.status === "absent" ? badgeCoral : badgeSoft}>
                    {STATUS_LABEL[d.status as DayStatus] ?? d.status}
                  </span>
                  {d.is_early_departure ? <span className={badgeMuted}>Left early</span> : null}
                </span>
                <span className="text-ink-muted">
                  {formatTimeIst(d.first_check_in_at)} – {formatTimeIst(d.last_check_out_at)}
                </span>
                <span className="ml-auto font-medium text-ink">{formatMinutes(d.worked_minutes)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-ink-muted">No earlier records yet.</p>
        )}
        <p className="mt-3 text-xs text-ink-muted">
          Forgot to check out or a time is wrong?{" "}
          <Link href="/me/requests#correction" className="font-semibold text-brand underline">
            Request a correction
          </Link>{" "}
          within 2 working days.
        </p>
      </section>
    </>
  );
}
