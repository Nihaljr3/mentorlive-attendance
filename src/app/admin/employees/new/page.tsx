import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/session";
import { activeDepartments } from "@/lib/admin/queries";
import { todayIst } from "@/lib/dates";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/states";
import { buttonPrimary, cardClass } from "@/components/ui/styles";
import { IconBuilding, IconChevronLeft, IconInfo } from "@/components/icons";
import { createEmployee } from "../actions";
import { NewEmployeeForm } from "./new-employee-form";

export const metadata: Metadata = { title: "Add employee · MENTORLIVE Attendance" };

export default async function NewEmployeePage() {
  await requireAdmin();
  const departments = await activeDepartments();

  return (
    <div>
      <Link href="/admin/employees" className="mb-3 inline-flex items-center gap-1 text-sm font-medium text-ink-muted hover:text-brand">
        <IconChevronLeft className="h-4 w-4" /> All employees
      </Link>
      <PageHeader title="Add employee" description="Creates the account and a one-time link for the person to set their password." />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className={`${cardClass} p-4 sm:p-6 lg:col-span-2`}>
          {departments.length ? (
            <NewEmployeeForm action={createEmployee} departments={departments} today={todayIst()} />
          ) : (
            <EmptyState
              icon={<IconBuilding />}
              title="Add a department first"
              description="Every employee belongs to a department. Create one in Settings, then come back."
              action={
                <Link href="/admin/settings#departments" className={buttonPrimary}>
                  Open Settings
                </Link>
              }
            />
          )}
        </div>

        <aside className={`${cardClass} h-fit p-4 text-sm sm:p-5`} aria-label="What happens next">
          <h2 className="flex items-center gap-2 text-base font-semibold text-ink">
            <IconInfo className="h-5 w-5 text-brand" /> What happens next
          </h2>
          <ul className="mt-3 space-y-2.5 text-ink-muted">
            <li>The employee code (MLE-…) is assigned automatically and never reused.</li>
            <li>A one-time setup link is created. It works once and expires after 48 hours.</li>
            <li>The link is emailed when email is set up. You can always copy it and send it yourself.</li>
            <li>The employee chooses their own password. Nobody else ever sees it.</li>
          </ul>
        </aside>
      </div>
    </div>
  );
}
