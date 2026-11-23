import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatDate, hhmm, todayIst } from "@/lib/dates";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/states";
import { cardClass } from "@/components/ui/styles";
import { IconBuilding, IconCalendar, IconClock, IconInfo, IconLeave, IconMapPin, IconShield } from "@/components/icons";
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

const SECTIONS = [
  { id: "office", label: "Office location", icon: <IconMapPin /> },
  { id: "working", label: "Working times", icon: <IconClock /> },
  { id: "holidays", label: "Public holidays", icon: <IconCalendar /> },
  { id: "departments", label: "Departments", icon: <IconBuilding /> },
  { id: "leave", label: "Leave and approvals", icon: <IconLeave /> },
  { id: "security", label: "Login and security", icon: <IconShield /> },
];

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
    <div>
      <PageHeader title="Settings" description="Changes apply straight away and are recorded in the audit log." />

      <div className="lg:grid lg:grid-cols-[13rem_1fr] lg:gap-8">
        {/* section navigation: chips on phones, sticky list on desktop */}
        <nav aria-label="Settings sections" className="mb-6 lg:mb-0">
          <ul className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:sticky lg:top-8 lg:block lg:space-y-1 lg:overflow-visible lg:pb-0">
            {SECTIONS.map((sec) => (
              <li key={sec.id} className="shrink-0">
                <a
                  href={`#${sec.id}`}
                  className="flex items-center gap-2 whitespace-nowrap rounded-lg border border-line bg-surface px-3 py-2 text-sm font-medium text-ink transition hover:bg-brand-soft hover:text-brand lg:border-transparent lg:bg-transparent"
                >
                  <span className="text-ink-muted">{sec.icon}</span>
                  {sec.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="min-w-0 space-y-6">
          <Section id="office" icon={<IconMapPin />} title="Office location" description="Where check-in is allowed.">
            <OfficeForm action={saveOffice} s={values} />
          </Section>

          <Section id="working" icon={<IconClock />} title="Working times" description="Check-in, lunch, required hours and working days.">
            <WorkingForm action={saveWorking} s={values} />
          </Section>

          <Section id="holidays" icon={<IconCalendar />} title="Public holidays" description="Holidays are days off and are not counted as working days.">
            <AddHolidayForm action={addHoliday} />
            <HolidayList title="Upcoming" items={upcoming} />
            {past.length ? <HolidayList title="Past" items={past} /> : null}
          </Section>

          <Section id="departments" icon={<IconBuilding />} title="Departments" description="Used on employee profiles and in report filters. Departments are deactivated, never deleted.">
            <AddDepartmentForm action={addDepartment} />
            <div className="mt-2 divide-y divide-line">
              {(departments ?? []).map((d) => (
                <DepartmentRow key={d.id} action={updateDepartment} d={d} />
              ))}
            </div>
            {!departments?.length ? <EmptyState icon={<IconBuilding />} title="No departments yet" description="Add the first one above." /> : null}
          </Section>

          <Section id="leave" icon={<IconLeave />} title="Leave and approvals" description="Carry-over, approval timing and supporting documents.">
            <LeaveForm action={saveLeave} s={values} />
            <div className="mt-6 flex items-start gap-2 rounded-lg bg-brand-soft/60 p-3 text-sm text-ink">
              <IconInfo className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
              <p>
                Leave year: January to December. Each person gets sick 6, casual 6 and personal 6 days a year; people who join mid-year get a pro-rated share.
                Records of people who leave are kept for 1 year after their last day.
              </p>
            </div>
          </Section>

          <Section id="security" icon={<IconShield />} title="Login and security" description="How accounts are protected.">
            <LoginSettingsForm action={saveLogin} s={values} />
            <ul className="mt-6 space-y-2 rounded-lg bg-canvas p-4 text-sm text-ink-muted">
              <li>Passwords need at least 8 characters, with a letter and a number.</li>
              <li>A login lasts 30 days from the last visit, or until the person logs out.</li>
              <li>Accounts are created by an admin only; there is no public sign-up.</li>
              <li>
                Admins change their own password under{" "}
                <Link href="/admin/account" className="font-medium text-brand hover:underline">
                  Account
                </Link>
                . Employees get a new setup link from HR.
              </li>
            </ul>
          </Section>
        </div>
      </div>
    </div>
  );
}

function Section({ id, icon, title, description, children }: { id: string; icon: React.ReactNode; title: string; description: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={`${cardClass} scroll-mt-20 p-4 sm:p-6 lg:scroll-mt-8`}>
      <header className="mb-5 flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">{icon}</span>
        <div>
          <h2 id={`${id}-title`} className="text-base font-semibold text-ink">
            {title}
          </h2>
          <p className="mt-0.5 text-sm text-ink-muted">{description}</p>
        </div>
      </header>
      {children}
    </section>
  );
}

function HolidayList({ title, items }: { title: string; items: { id: string; holiday_date: string; name: string }[] }) {
  return (
    <div className="mt-6">
      <h3 className="mb-2 text-sm font-semibold text-ink">{title}</h3>
      {items.length ? (
        <ul className="divide-y divide-line rounded-lg border border-line">
          {items.map((h) => (
            <li key={h.id} className="flex items-center gap-3 px-4 py-2.5">
              <span className="w-28 shrink-0 text-sm font-medium text-ink">{formatDate(h.holiday_date)}</span>
              <span className="min-w-0 flex-1 truncate text-sm text-ink">{h.name}</span>
              <DeleteHolidayButton action={deleteHoliday} id={h.id} name={h.name} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-lg border border-dashed border-line px-4 py-3 text-sm text-ink-muted">None.</p>
      )}
    </div>
  );
}

