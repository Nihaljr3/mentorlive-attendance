import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth-shell";
import { getCurrentUser, homePathFor } from "@/lib/auth/session";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Log in · MENTORLIVE Attendance" };

const NOTICES: Record<string, string> = {
  "password-set": "Your password is set. Log in with your employee code.",
  "logged-out": "You have been logged out.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const user = await getCurrentUser();
  if (user) redirect(homePathFor(user));

  const { notice } = await searchParams;

  return (
    <AuthShell title="Log in" subtitle="Use your employee code and password.">
      <LoginForm notice={notice ? NOTICES[notice] : undefined} />
    </AuthShell>
  );
}
