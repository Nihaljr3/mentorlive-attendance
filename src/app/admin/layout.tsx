import { requireAdmin } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { roleLabel } from "@/lib/admin/queries";
import { AdminShell } from "./admin-shell";

// Every page under /admin requires an active admin.
// (Each page and server action also checks again.)
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAdmin();
  const supabase = await createClient();
  const [{ count: leave }, { count: corrections }] = await Promise.all([
    supabase.from("leave_requests").select("id", { count: "exact", head: true }).eq("status", "pending"),
    supabase.from("correction_requests").select("id", { count: "exact", head: true }).eq("status", "pending"),
  ]);
  return (
    <AdminShell
      user={{ fullName: user.fullName, code: user.employeeCode, roleLabel: roleLabel(user.roleKey) }}
      pending={(leave ?? 0) + (corrections ?? 0)}
    >
      {children}
    </AdminShell>
  );
}
