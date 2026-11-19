import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { todayIst } from "@/lib/dates";
import { ATTENDANCE_STATUSES, LEAVE_STATUSES, REPORTS, filtersToQuery, parseFilters } from "@/lib/reports/filters";
import { buildReport } from "@/lib/reports/build";
import { STATUS_LABEL, type DayStatus } from "@/lib/attendance";
import { buttonPrimary, buttonSecondary, cardClass, inputClass, labelClass } from "@/components/ui/styles";

export const metadata: Metadata = { title: "Reports · MENTORLIVE Attendance" };

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  const today = todayIst();
  const f = parseFilters(await searchParams, today);
  const supabase = await createClient();
  const [{ data: departments }, { data: people }, report] = await Promise.all([
    supabase.from("departments").select("id, name").order("name"),
    supabase.from("profiles").select("id, full_name, employee_code").order("employee_code"),
    buildReport(f),
  ]);
  const sheet = report.sheets[0];
  const statuses = f.report === "leave" ? LEAVE_STATUSES : ATTENDANCE_STATUSES;
  const showStatus = f.report === "daily" || f.report === "leave";

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold text-brand">Reports</h1>

      <nav aria-label="Report type" className="flex flex-wrap gap-2">
        {REPORTS.map((r) => (
          <Link
            key={r.key}
            href={`/admin/reports?${filtersToQuery({ ...f, report: r.key, status: null })}`}
            aria-current={r.key === f.report ? "page" : undefined}
            className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${
              r.key === f.report ? "border-brand bg-brand text-white" : "border-line bg-white text-brand hover:bg-brand-soft"
            }`}
          >
            {r.label}
          </Link>
        ))}
      </nav>

      <form method="get" className={`${cardClass} grid gap-3 sm:grid-cols-3`}>
        <input type="hidden" name="r" value={f.report} />
        {f.report === "daily" ? (
          <label className={labelClass}>
            Date
            <input type="date" name="date" defaultValue={f.date} max={today} className={inputClass} />
          </label>
        ) : f.report === "monthly" || f.report === "payroll" ? (
          <label className={labelClass}>
            Month
            <input type="month" name="month" defaultValue={f.month} max={today.slice(0, 7)} className={inputClass} />
          </label>
        ) : (
          <>
            <label className={labelClass}>
              From
              <input type="date" name="from" defaultValue={f.from} className={inputClass} />
            </label>
            <label className={labelClass}>
              To
              <input type="date" name="to" defaultValue={f.to} className={inputClass} />
            </label>
          </>
        )}
        <label className={labelClass}>
          Department
          <select name="dept" defaultValue={f.dept ?? ""} className={inputClass}>
            <option value="">All</option>
            {(departments ?? []).map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
        <label className={labelClass}>
          Person
          <select name="user" defaultValue={f.user ?? ""} className={inputClass}>
            <option value="">Everyone</option>
            {(people ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.employee_code} · {p.full_name}
              </option>
            ))}
          </select>
        </label>
        {showStatus ? (
          <label className={labelClass}>
            Status
            <select name="status" defaultValue={f.status ?? ""} className={inputClass}>
              <option value="">Any</option>
              {statuses.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s as DayStatus] ?? s[0].toUpperCase() + s.slice(1)}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label className="inline-flex items-center gap-2 self-end pb-3 text-sm text-ink">
          <input type="checkbox" name="admins" value="0" defaultChecked={f.hideAdmins} className="h-4 w-4 accent-[#512b81]" />
          Hide admins
        </label>
        <div className="flex flex-wrap items-end gap-2 sm:col-span-3">
          <button type="submit" className={buttonSecondary}>
            Show report
          </button>
          <a href={`/admin/reports/export?${filtersToQuery(f)}`} className={buttonPrimary}>
            Download Excel
          </a>
        </div>
      </form>

      <section className={`${cardClass} p-0`}>
        <div className="border-b border-line px-4 py-3">
          <h2 className="text-lg font-semibold text-brand">{report.title}</h2>
          <p className="text-sm text-ink-muted">
            {report.period} · {report.filterText}
          </p>
          {report.notes.map((n) => (
            <p key={n} className="mt-1 text-sm text-brand-dark">
              {n}
            </p>
          ))}
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-brand-soft text-xs uppercase tracking-wide text-brand-dark">
              <tr>
                {sheet.columns.map((c) => (
                  <th key={c} scope="col" className="whitespace-nowrap px-3 py-2 font-semibold">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {sheet.rows.map((row, i) => (
                <tr key={i} className="hover:bg-brand-soft/40">
                  {row.map((cell, j) => (
                    <td key={j} className="whitespace-nowrap px-3 py-2 text-ink">
                      {cell ?? "—"}
                    </td>
                  ))}
                </tr>
              ))}
              {!sheet.rows.length ? (
                <tr>
                  <td colSpan={sheet.columns.length} className="px-3 py-4 text-ink-muted">
                    No rows for these filters.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        {report.sheets.length > 1 ? (
          <p className="border-t border-line px-4 py-2 text-xs text-ink-muted">
            The Excel file also includes: {report.sheets.slice(1).map((s) => s.name).join(", ")}.
          </p>
        ) : null}
      </section>
    </div>
  );
}
