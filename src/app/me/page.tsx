import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "My attendance · MENTORLIVE Attendance" };

// Placeholder. Check-in and check-out are built in step 5.
export default async function EmployeeHome() {
  const user = await requireUser();
  if (user.isAdmin) redirect("/admin");

  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader user={user} />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
        <h1 className="text-2xl font-bold text-brand">Hello, {user.fullName}</h1>
        <p className="mt-2 text-ink-muted">You are logged in. Check-in and check-out come in step 5.</p>
      </main>
    </div>
  );
}
