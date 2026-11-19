import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatDate, todayIst } from "@/lib/dates";
import { STATUS_LABEL, formatMinutes, formatTimeIst, type DayStatus } from "@/lib/attendance";
import { badgeCoral, badgeMuted, badgeSoft, buttonSecondary, cardClass, inputClass } from "@/components/ui/styles";
import { setAbsent } from "./actions";
import { AbsentButton, AutoRefresh } from "./dashboard-client";

export const metadata: Metadata = { title: "Admin · MENTORLIVE Attendance" };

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

export default async function AdminHome({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const me = await requireAdmin();
  const today = todayIst();
  const { date: raw } = await searchParams;
  const date = raw && /^\d{4}-\d{2}-\d{2}$/.test(raw) && raw <= today ? raw : today;
  const isToday = date === today;

  const supabase = await createClient();
  const [{ data: rows, error }, { data: actions }, { data: holiday }] = await Promise.all([
    supabase.rpc("admin_day_overview", { p_date: date }),
    supabase.rpc("admin_needs_action"),
    supabase.from("holidays").select("name").eq("holiday_date", date).maybeSingle(),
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

  return (
    <div className="space-y-6">
      {isToday ? <AutoRefresh /> : null}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-brand">{isToday ? "Today" : formatDate(date)}</h1>
          <p className="text-sm text-ink-muted">
            {isToday ? `${formatDate(date)} · refreshes every minute` : "Earlier day"}
          </p>
        </div>
        <form method="get" className="flex items-end gap-2">
          <label className="text-sm font-medium text-ink">
            Date
            <input type="date" name="date" defaultValue={date} max={today} className={`${inputClass} w-44`} />
          </label>
          <button type="submit" className={`${buttonSecondary} mb-0`}>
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
        <p className={`${cardClass} text-sm text-ink`}>
          {holiday ? `Holiday: ${holiday.name}.` : "No one is expected to work on this day (weekly off)."}
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <Tile label={isToday ? "Checked in now" : "Never checked out"} value={checkedIn.length} />
          <Tile label="Checked out" value={checkedOut.length} />
          <Tile label="Late" value={late.length} accent={late.length > 0} />
          <Tile label={isToday ? "Not checked in yet" : "Pending"} value={notIn.length} accent={!isToday && notIn.length > 0} />
          <Tile label="Left early" value={early.length} />
          <Tile label="Absent" value={absent.length} />
        </div>
      )}

      <section className="overflow-hidden rounded-2xl border border-line bg-white">
        <h2 className="border-b border-line px-4 py-3 text-lg font-semibold text-brand">Everyone</h2>
        <ul className="divide-y divide-line">
          {people.map((p) => (
            <li key={p.user_id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-4">
              <div className="min-w-0 sm:w-56">
                <Link href={`/admin/employees/${p.user_id}`} className="font-semibold text-ink hover:text-brand">
                  {p.full_name}
                </Link>
                <p className="text-xs text-ink-muted">
                  {p.employee_code}
                  {p.account_type === "admin" ? " · Admin" : p.department ? ` · ${p.department}` : ""}
                </p>
              </div>
              <div className="flex flex-wrap gap-1 sm:w-48">
                <StatusBadge status={p.status} isToday={isToday} />
                {p.is_late && p.status !== "late" ? <span className={badgeCoral}>Late</span> : null}
                {p.is_early_departure ? <span className={badgeMuted}>Left early</span> : null}
              </div>
              <p className="text-sm text-ink sm:w-40">
                {formatTimeIst(p.first_check_in_at)} – {formatTimeIst(p.last_check_out_at)}
              </p>
              <p className="text-sm font-medium text-ink sm:w-20">{formatMinutes(p.worked_minutes)}</p>
              <p className="text-xs text-ink-muted sm:flex-1">
                {p.in_distance_m !== null ? (
                  <>
                    In: {Math.round(p.in_distance_m)} m away, ±{Math.round(p.in_accuracy_m ?? 0)} m{" "}
                    <a
                      href={`https://www.google.com/maps?q=${p.in_latitude},${p.in_longitude}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-brand underline"
                    >
                      View on map
                    </a>
                  </>
                ) : null}
              </p>
              {!isToday && p.user_id !== me.id && (p.status === "pending" || p.status === "absent") ? (
                <AbsentButton action={setAbsent} userId={p.user_id} date={date} absent={p.status === "pending"} name={p.full_name} />
              ) : null}
            </li>
          ))}
          {!people.length ? <li className="px-4 py-3 text-sm text-ink-muted">No one to show.</li> : null}
        </ul>
      </section>

      <section className={cardClass}>
        <h2 className="text-lg font-semibold text-brand">Needs action (last 30 days)</h2>
        <p className="mb-3 text-sm text-ink-muted">
          Pending: no check-in — confirm as absent if they did not work. Incomplete: no check-out — fixed by the
          employee&apos;s correction request (step 7).
        </p>
        {needs.length ? (
          <ul className="divide-y divide-line">
            {needs.map((n) => (
              <li key={`${n.user_id}-${n.work_date}`} className="flex flex-wrap items-center gap-3 py-2.5 text-sm">
                <span className="w-28 font-medium text-ink">{formatDate(n.work_date)}</span>
                <span className="min-w-0 flex-1 text-ink">
                  {n.full_name} <span className="text-ink-muted">{n.employee_code}</span>
                </span>
                <span className={badgeCoral}>{STATUS_LABEL[n.status]}</span>
                {n.status === "pending" && n.user_id !== me.id ? (
                  <AbsentButton action={setAbsent} userId={n.user_id} date={n.work_date} absent name={n.full_name} />
                ) : (
                  <span className="w-28 text-right text-xs text-ink-muted">
                    {n.user_id === me.id ? "Other admin" : "Awaiting correction"}
                  </span>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-ink-muted">Nothing to do.</p>
        )}
      </section>
    </div>
  );
}

function Tile({ label, value, accent }: { label: string; value: number; accent?: boolean }) {
  return (
    <div className={`${cardClass} p-4 ${accent ? "border-coral" : ""}`}>
      <p className="text-xs text-ink-muted">{label}</p>
      <p className="mt-1 text-2xl font-bold text-brand">{value}</p>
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
