import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/session";
import { roleLabel } from "@/lib/admin/queries";
import { PageHeader, SectionHeading } from "@/components/ui/page-header";
import { Avatar } from "@/components/ui/avatar";
import { cardClass } from "@/components/ui/styles";
import { changeOwnPassword } from "./actions";
import { PasswordForm } from "./password-form";

export const metadata: Metadata = { title: "Account · MENTORLIVE Attendance" };

export default async function AccountPage() {
  const me = await requireAdmin();
  return (
    <div>
      <PageHeader title="Account" description="Your sign-in details." />

      <div className="grid gap-6 lg:grid-cols-3">
        <section className={`${cardClass} h-fit p-4 sm:p-5`} aria-label="Profile">
          <div className="flex items-center gap-3">
            <Avatar name={me.fullName} size="lg" />
            <div className="min-w-0">
              <p className="truncate font-semibold text-ink">{me.fullName}</p>
              <p className="font-mono text-xs text-ink-muted">{me.employeeCode}</p>
              <p className="text-xs text-ink-muted">{roleLabel(me.roleKey)}</p>
            </div>
          </div>
        </section>

        <section className={`${cardClass} p-4 sm:p-6 lg:col-span-2`} aria-labelledby="pw-heading">
          <SectionHeading
            title="Change password"
            description="Enter your current password, then choose a new one. You stay signed in here; other devices are signed out."
          />
          <div className="mt-5">
            <PasswordForm action={changeOwnPassword} />
          </div>
        </section>
      </div>
    </div>
  );
}
