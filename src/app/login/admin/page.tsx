import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth-shell";
import { getCurrentUser, homePathFor } from "@/lib/auth/session";
import { LoginForm } from "../login-form";

export const metadata: Metadata = { title: "Admin sign in · MENTORLIVE Attendance", robots: { index: false, follow: false } };

const NOTICES: Record<string, string> = {
  "password-set": "Your password is set. Log in with your admin code.",
  "logged-out": "You have been logged out.",
  "password-changed": "Your password was changed. Log in with your new password.",
};

export default async function AdminLoginPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const user = await getCurrentUser();
  if (user) redirect(homePathFor(user));

  const { notice } = await searchParams;

  return (
    <AuthShell variant="admin" title="Admin sign in" subtitle="HR and backup admin. Use your admin code (like MLA-0001).">
      <LoginForm portal="admin" notice={notice ? NOTICES[notice] : undefined} />
      <p className="mt-5 border-t border-line pt-4 text-center text-sm text-ink-muted">
        Employee?{" "}
        <Link href="/login" className="font-semibold text-brand underline">
          Employee sign-in
        </Link>
      </p>
    </AuthShell>
  );
}
