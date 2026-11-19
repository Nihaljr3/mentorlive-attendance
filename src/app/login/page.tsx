import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth-shell";
import { getCurrentUser, homePathFor } from "@/lib/auth/session";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Employee sign in · MENTORLIVE Attendance" };

const NOTICES: Record<string, string> = {
  "password-set": "Your password is set. Log in with your code.",
  "logged-out": "You have been logged out.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const user = await getCurrentUser();
  if (user) redirect(homePathFor(user));

  const { notice } = await searchParams;

  return (
    <AuthShell title="Employee sign in" subtitle="Use your employee code (like MLE-0001) and password.">
      <LoginForm portal="employee" notice={notice ? NOTICES[notice] : undefined} />
      <p className="mt-5 border-t border-line pt-4 text-center text-sm text-ink-muted">
        Admin or HR?{" "}
        <Link href="/login/admin" className="font-semibold text-brand underline">
          Admin sign-in
        </Link>
      </p>
    </AuthShell>
  );
}
