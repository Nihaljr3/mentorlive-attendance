import type { Metadata } from "next";
import { AppHeader } from "@/components/app-header";
import { requireAdmin } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Admin · MENTORLIVE Attendance" };

// Placeholder. The admin dashboard is built in steps 4 and 6.
export default async function AdminHome() {
  const user = await requireAdmin();

  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader user={user} />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
        <h1 className="text-2xl font-bold text-brand">Admin</h1>
        <p className="mt-2 text-ink-muted">You are logged in as an admin. Employee management comes in step 4.</p>
      </main>
    </div>
  );
}
