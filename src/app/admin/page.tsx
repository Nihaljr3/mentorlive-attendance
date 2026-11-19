import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { cardClass } from "@/components/ui/styles";

export const metadata: Metadata = { title: "Admin · MENTORLIVE Attendance" };

// Overview. The full dashboard (today's status) comes in step 6.
export default async function AdminHome() {
  const user = await requireAdmin();
  const supabase = await createClient();
  const { count: employees } = await supabase
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .eq("account_type", "employee")
    .eq("is_active", true);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-brand">Hello, {user.fullName}</h1>
        <p className="mt-1 text-ink-muted">Today&apos;s attendance dashboard comes in step 6.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Link href="/admin/employees" className={`${cardClass} block transition hover:border-brand`}>
          <p className="text-sm text-ink-muted">Active employees</p>
          <p className="mt-1 text-3xl font-bold text-brand">{employees ?? 0}</p>
          <p className="mt-2 text-sm font-semibold text-brand underline">Manage employees</p>
        </Link>
        <Link href="/admin/settings" className={`${cardClass} block transition hover:border-brand`}>
          <p className="text-sm text-ink-muted">Office, working times, holidays</p>
          <p className="mt-2 text-sm font-semibold text-brand underline">Open settings</p>
        </Link>
      </div>
    </div>
  );
}
