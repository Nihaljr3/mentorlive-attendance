import { AppShell } from "@/components/app-shell";
import { requireUser } from "@/lib/auth/session";
import { pendingRequestCount, roleLabel } from "@/lib/admin/queries";

// Employee pages. Admins see the same pages inside the admin shell (their own attendance
// and leave), so the sidebar stays the same when they switch between areas.
export default async function MeLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const shellUser = { fullName: user.fullName, code: user.employeeCode, roleLabel: roleLabel(user.roleKey) };
  const pending = user.isAdmin ? await pendingRequestCount() : 0;
  return (
    <AppShell variant={user.isAdmin ? "admin" : "employee"} user={shellUser} pending={pending}>
      {children}
    </AppShell>
  );
}
