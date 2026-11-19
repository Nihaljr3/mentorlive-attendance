import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatDate, todayIst } from "@/lib/dates";
import { STATUS_LABEL, formatMinutes, formatTimeIst, type DayStatus } from "@/lib/attendance";
import { badgeCoral, badgeMuted, badgeSoft, buttonSecondary, inputClass } from "@/components/ui/styles";
import { IconAlert, IconCheck, IconClock, IconUserOff, IconUsers } from "@/components/icons";
import { setAbsent } from "./actions";
import { AbsentButton, AutoRefresh } from "./dashboard-client";
import { WeekChart, type WeekDay } from "./week-chart";

export const metadata: Metadata = { title: "Overview · MENTORLIVE Attendance" };

type Row = {
  user_id: string;
  employee_code: string;
  full_name: string;
  account_type: "admin" | "employee";
  department: string | null;
  expected: boolean;
  status: DayStatus | null;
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
  account_type: string;
  work_date: string;
  status: "pending" | "incomplete";
};

type ReportDay = { work_date: string; working_day: boolean; status: string };

const card = "rounded-2xl border border-line bg-white shadow-sm";

function addDays(d: string, n: number) {
  return new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

export default async function AdminHome({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const me = await requireAdmin();
  const today = todayIst();
  const { date: raw } = await searchParams;
  const date = raw && /^\d{4}-\d{2}-\d{2}$/.test(raw) && raw <= today ? raw : today;
  const isToday = date === today;

  const supabase = await createClient();
  const [{ data: rows, error }, { data: actions }, { data: holiday }, { data: week }] = await Promise.all([
    supabase.rpc("admin_day_overview", { p_date: date }),
    supabase.rpc("admin_needs_action"),
    supabase.from("holidays").select("name").eq("holiday_date", date).maybeSingle(),
    supabase.rpc("admin_report_days", { p_from: addDays(today, -6), p_to: today }),
  ]);
  if (error) throw new Error(error.message);

  const people = (rows ?? []) as Row[];
  const expected = people.filter((p) => p.expected);
  const checkedIn = expected.filter((p) => p.status === "incomplete");
  const checkedOut = expected.filter((p) => p.status === "present" || p.status === "late");
  const late = expected.filter((p) => p.is_late);
  const notIn = expected.filter((p) => p.status === "pending");
  const early = expected.filter((p) => p.is_early_departure);
  const absent = expected.filter((p) => p.status === "absent");
  const needs = (actions ?? []) as ActionRow[];

  // 7-day chart: one bar per working day
  const byDay = new Map<string, WeekDay>();
  for (const r of (week ?? []) as ReportDay[]) {
    if (!r.working_day || r.status === "holiday" || r.status === "weekly_off" || r.status === "not_yet") continue;
    const d = byDay.get(r.work_date) ?? {
      label: new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${r.work_date}T00:00:00Z`)),
      Present: 0,
      Late: 0,
      Leave: 0,
      Absent: 0,
      Unresolved: 0,
    };
    if (r.status === "present" || (r.status === "incomplete" && r.work_date === today)) d.Present++;
    else if (r.status === "late") d.Late++;
    else if (r.status === "on_leave" || r.status === "half_day_leave") d.Leave++;
    else if (r.status === "absent") d.Absent++;
    else d.Unresolved++;
    byDay.set(r.work_date, d);
  }
  const weekData = [...byDay.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, v]) => v);

  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hour12: false, timeZone: "Asia/Kolkata" }).format(new Date()));
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  return (
    <div className="space-y-6">
      {isToday ? <AutoRefresh /> : null}

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-ink-muted">{isToday ? `${greeting}, ${me.fullName.split(" ")[0]}` : "Earlier day"}</p>
          <h1 className="text-2xl font-bold text-brand">{isToday ? "Today" : formatDate(date)}</h1>
          <p className="text-sm text-ink-muted">{isToday ? `${formatDate(date)} · refreshes every minute` : "Showing a past day"}</p>
        </div>
        <form method="get" className="flex items-end gap-2">
          <label className="text-sm font-medium text-ink">
            Date
            <input type="date" name="date" defaultValue={date} max={today} className={`${inputClass} w-44`} />
          </label>
          <button type="submit" className={buttonSecondary}>
            Show
          </button>
          {!isToday ? (
            <Link href="/admin" className={buttonSecondary}>
              Today
            </Link>
          ) : null}
        </form>
      </div>

      {holiday || !expected.length ? (
        <p className={`${card} p-4 text-sm text-ink`}>
          {holiday ? `Holiday: ${holiday.name}.` : "No one is expected to work on this day (weekly off)."}
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <Tile icon={<IconClock />} label={isToday ? "Checked in now" : "Never checked out"} value={checkedIn.length} tone="purple" />
          <Tile icon={<IconCheck />} label="Checked out" value={checkedOut.length} tone="purple" />
          <Tile icon={<IconAlert />} label="Late" value={late.length} tone="coral" hot={late.length > 0} />
          <Tile icon={<IconUsers />} label={isToday ? "Not checked in yet" : "Pending"} value={notIn.length} tone="grey" hot={!isToday && notIn.length > 0} />
          <Tile icon={<IconClock />} label="Left early" value={early.length} tone="grey" />
          <Tile icon={<IconUserOff />} label="Absent" value={absent.length} tone="dark" />
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-3">
        <section className={`${card} xl:col-span-2`}>
          <h2 className="border-b border-line px-5 py-4 text-lg font-semibold text-brand">Everyone</h2>
          <ul className="divide-y divide-line">
            {people.map((p) => (
              <li key={p.user_id} className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center">
                <div className="flex min-w-0 items-center gap-3 sm:w-60">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-soft text-sm font-bold text-brand">
                    {initials(p.full_name)}
                  </span>
                  <div className="min-w-0">
                    <Link href={`/admin/employees/${p.user_id}`} className="block truncate font-semibold text-ink hover:text-brand">
                      {p.full_name}
                    </Link>
                    <p className="truncate text-xs text-ink-muted">
                      {p.employee_code}
                      {p.account_type === "admin" ? " · Admin" : p.department ? ` · ${p.department}` : ""}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1 sm:w-44">
                  <StatusBadge status={p.status} isToday={isToday} />
                  {p.is_late && p.status !== "late" ? <span className={badgeCoral}>Late</span> : null}
                  {p.is_early_departure ? <span className={badgeMuted}>Left early</span> : null}
                </div>
                <div className="text-sm text-ink sm:w-40">
                  <p>
                    {formatTimeIst(p.first_check_in_at)} – {formatTimeIst(p.last_check_out_at)}
                  </p>
                  <p className="text-xs text-ink-muted">{formatMinutes(p.worked_minutes)}</p>
                </div>
                <p className="text-xs text-ink-muted sm:flex-1">
                  {p.in_distance_m !== null ? (
                    <>
                      {Math.round(p.in_distance_m)} m away, ±{Math.round(p.in_accuracy_m ?? 0)} m{" "}
                      <a
                        href={`https://www.google.com/maps?q=${p.in_latitude},${p.in_longitude}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-brand underline"
                      >
                        Map
                      </a>
                    </>
                  ) : null}
                </p>
                {!isToday && p.user_id !== me.id && (p.status === "pending" || p.status === "absent") ? (
                  <AbsentButton action={setAbsent} userId={p.user_id} date={date} absent={p.status === "pending"} name={p.full_name} />
                ) : null}
              </li>
            ))}
            {!people.length ? <li className="px-5 py-4 text-sm text-ink-muted">No one to show.</li> : null}
          </ul>
        </section>

        <div className="space-y-6">
          <section className={`${card} p-5`}>
            <h2 className="mb-1 text-lg font-semibold text-brand">Last 7 days</h2>
            <p className="mb-3 text-xs text-ink-muted">Working days only. Unresolved = Pending or Incomplete.</p>
            {weekData.length ? <WeekChart data={weekData} /> : <p className="text-sm text-ink-muted">No data yet.</p>}
          </section>

          <section className={`${card} p-5`}>
            <h2 className="text-lg font-semibold text-brand">Needs action</h2>
            <p className="mb-3 text-xs text-ink-muted">Last 30 days. Pending: confirm as absent if they did not work. Incomplete: waits for their correction request.</p>
            {needs.length ? (
              <ul className="max-h-96 divide-y divide-line overflow-y-auto">
                {needs.map((n) => (
                  <li key={`${n.user_id}-${n.work_date}`} className="flex flex-wrap items-center gap-2 py-2.5 text-sm">
                    <span className="w-24 font-medium text-ink">{formatDate(n.work_date)}</span>
                    <span className="min-w-0 flex-1 truncate text-ink">{n.full_name}</span>
                    <span className={badgeCoral}>{STATUS_LABEL[n.status]}</span>
                    {n.status === "pending" && n.user_id !== me.id ? (
                      <AbsentButton action={setAbsent} userId={n.user_id} date={n.work_date} absent name={n.full_name} />
                    ) : (
                      <span className="w-24 text-right text-xs text-ink-muted">{n.user_id === me.id ? "Other admin" : "Awaiting"}</span>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-muted">Nothing to do. 🎉</p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

const TONES = {
  purple: "bg-brand-soft text-brand",
  coral: "bg-coral text-brand-dark",
  grey: "bg-[#ece9f2] text-ink",
  dark: "bg-brand-dark text-white",
} as const;

function Tile({ icon, label, value, tone, hot }: { icon: React.ReactNode; label: string; value: number; tone: keyof typeof TONES; hot?: boolean }) {
  return (
    <div className={`${card} flex items-center gap-3 p-4 ${hot ? "border-coral" : ""}`}>
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${TONES[tone]}`}>{icon}</span>
      <div className="min-w-0">
        <p className="text-2xl font-bold leading-none text-ink">{value}</p>
        <p className="mt-1 text-xs leading-tight text-ink-muted">{label}</p>
      </div>
    </div>
  );
}

function StatusBadge({ status, isToday }: { status: DayStatus | null; isToday: boolean }) {
  if (!status) return <span className={badgeMuted}>—</span>;
  if (isToday && status === "incomplete") return <span className={badgeSoft}>Checked in</span>;
  if (isToday && status === "pending") return <span className={badgeMuted}>Not in yet</span>;
  const warn = status === "pending" || status === "incomplete" || status === "absent";
  return <span className={warn ? badgeCoral : badgeSoft}>{STATUS_LABEL[status]}</span>;
}
