import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth-shell";
import { hashSetupToken } from "@/lib/auth/setup-link";
import { createAdminClient } from "@/lib/supabase/admin";
import { SetupForm } from "./setup-form";

export const metadata: Metadata = {
  title: "Set your password · MENTORLIVE Attendance",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export default async function SetupPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;

  let account: { employee_code: string; full_name: string } | undefined;
  if (token && TOKEN_PATTERN.test(token)) {
    const { data } = await createAdminClient().rpc("setup_token_lookup", { p_token_hash: hashSetupToken(token) });
    account = (data as { employee_code: string; full_name: string }[] | null)?.[0];
  }

  if (!token || !account) {
    return (
      <AuthShell title="Link not valid" subtitle="This setup link has expired or was already used.">
        <p className="text-sm text-ink">Ask HR to send you a new setup link.</p>
        <Link href="/login" className="mt-5 inline-block text-sm font-semibold text-brand underline">
          Go to login
        </Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell title={`Welcome, ${account.full_name}`} subtitle="Choose a password for your account.">
      <div className="mb-5 rounded-lg bg-brand-soft px-3 py-2">
        <p className="text-xs text-ink-muted">Your employee code</p>
        <p className="text-lg font-semibold tracking-wide text-brand">{account.employee_code}</p>
        <p className="text-xs text-ink-muted">You will log in with this code.</p>
      </div>
      <SetupForm token={token} />
    </AuthShell>
  );
}
