import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatDate, hhmm, todayIst } from "@/lib/dates";
import { cardClass } from "@/components/ui/styles";
import {
  addDepartment,
  addHoliday,
  deleteHoliday,
  saveLeave,
  saveLogin,
  saveOffice,
  saveWorking,
  updateDepartment,
} from "./actions";
import {
  AddDepartmentForm,
  AddHolidayForm,
  DeleteHolidayButton,
  DepartmentRow,
  LeaveForm,
  LoginSettingsForm,
  OfficeForm,
  WorkingForm,
  type SettingsValues,
} from "./settings-forms";

export const metadata: Metadata = { title: "Settings · MENTORLIVE Attendance" };

export default async function SettingsPage() {
  await requireAdmin();
  const supabase = await createClient();
  const [{ data: s }, { data: holidays }, { data: departments }] = await Promise.all([
    supabase.from("settings").select("*").eq("id", true).single(),
    supabase.from("holidays").select("id, holiday_date, name").order("holiday_date"),
    supabase.from("departments").select("id, name, is_active").order("is_active", { ascending: false }).order("name"),
  ]);
  if (!s) throw new Error("Settings not found");

  const values: SettingsValues = {
    ...s,
    check_in_opens_at: hhmm(s.check_in_opens_at),
    late_after: hhmm(s.late_after),
    lunch_start: hhmm(s.lunch_start),
    lunch_end: hhmm(s.lunch_end),
    leave_carry_over_max_days: Number(s.leave_carry_over_max_days),
  };
  const today = todayIst();
  const upcoming = (holidays ?? []).filter((h) => h.holiday_date >= today);
  const past = (holidays ?? []).filter((h) => h.holiday_date < today).reverse();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-brand">Settings</h1>
        <p className="mt-1 text-sm text-ink-muted">Changes apply immediately and are recorded in the audit log.</p>
      </div>

      <Section title="Office location">
        <OfficeForm action={saveOffice} s={values} />
      </Section>

      <Section title="Working times">
        <WorkingForm action={saveWorking} s={values} />
      </Section>

      <Section id="holidays" title="Public holidays">
        <AddHolidayForm action={addHoliday} />
        <HolidayList title="Upcoming" items={upcoming} />
        {past.length ? <HolidayList title="Past" items={past} /> : null}
      </Section>

      <Section id="departments" title="Departments">
        <AddDepartmentForm action={addDepartment} />
        <div className="mt-2 divide-y divide-line">
          {(departments ?? []).map((d) => (
            <DepartmentRow key={d.id} action={updateDepartment} d={d} />
          ))}
        </div>
        {!departments?.length ? <p className="mt-3 text-sm text-ink-muted">No departments yet.</p> : null}
      </Section>

      <Section title="Leave and approvals">
        <LeaveForm action={saveLeave} s={values} />
        <dl className="mt-5 grid gap-2 rounded-lg bg-brand-soft p-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-ink-muted">Leave year</dt>
            <dd className="font-medium text-ink">Not decided yet</dd>
          </div>
          <div>
            <dt className="text-ink-muted">Leave for mid-year joiners</dt>
            <dd className="font-medium text-ink">Not decided yet</dd>
          </div>
        </dl>
      </Section>

      <Section title="Login">
        <LoginSettingsForm action={saveLogin} s={values} />
        <p className="mt-4 text-sm text-ink-muted">Records of people who leave are kept for 1 year after their last day.</p>
      </Section>
    </div>
  );
}

function Section({ title, id, children }: { title: string; id?: string; children: React.ReactNode }) {
  return (
    <section id={id} className={`${cardClass} scroll-mt-4`}>
      <h2 className="mb-4 text-lg font-semibold text-brand">{title}</h2>
      {children}
    </section>
  );
}

function HolidayList({ title, items }: { title: string; items: { id: string; holiday_date: string; name: string }[] }) {
  return (
    <div className="mt-5">
      <h3 className="text-sm font-semibold text-ink-muted">{title}</h3>
      {items.length ? (
        <ul className="mt-2 divide-y divide-line">
          {items.map((h) => (
            <li key={h.id} className="flex items-center gap-3 py-2">
              <span className="w-28 shrink-0 text-sm font-medium text-ink">{formatDate(h.holiday_date)}</span>
              <span className="flex-1 text-sm text-ink">{h.name}</span>
              <DeleteHolidayButton action={deleteHoliday} id={h.id} name={h.name} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-ink-muted">None.</p>
      )}
    </div>
  );
}
