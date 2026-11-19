import { AppHeader } from "@/components/app-header";
import { requireAdmin } from "@/lib/auth/session";
import { AdminNav } from "./admin-nav";

// Every page under /admin requires an active admin.
// (Each page and server action also checks again.)
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAdmin();
  return (
    <div className="flex min-h-dvh flex-col bg-[#fbfaFd]">
      <AppHeader user={user} />
      <AdminNav />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">{children}</main>
    </div>
  );
}
