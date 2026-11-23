import { AppShell } from "@/components/app-shell";
import { requireAdmin } from "@/lib/auth/session";
import { pendingRequestCount, roleLabel } from "@/lib/admin/queries";

// Every page under /admin requires an active admin.
// (Each page and server action also checks again.)
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAdmin();
  const pending = await pendingRequestCount();
  return (
    <AppShell variant="admin" user={{ fullName: user.fullName, code: user.employeeCode, roleLabel: roleLabel(user.roleKey) }} pending={pending}>
      {children}
    </AppShell>
  );
}
