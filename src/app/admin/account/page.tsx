import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/session";
import { roleLabel } from "@/lib/admin/queries";
import { cardClass } from "@/components/ui/styles";
import { changeOwnPassword } from "./actions";
import { PasswordForm } from "./password-form";

export const metadata: Metadata = { title: "My account · MENTORLIVE Attendance" };

export default async function AccountPage() {
  const me = await requireAdmin();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-brand">My account</h1>
        <p className="text-sm text-ink-muted">
          {me.fullName} · {me.employeeCode} · {roleLabel(me.roleKey)}
        </p>
      </div>

      <section className={`${cardClass} p-5`}>
        <h2 className="text-lg font-semibold text-brand">Change password</h2>
        <p className="mb-4 mt-1 text-sm text-ink-muted">
          Enter your current password, then choose a new one. You stay signed in here; other devices are signed out.
        </p>
        <PasswordForm action={changeOwnPassword} />
      </section>
    </div>
  );
}
