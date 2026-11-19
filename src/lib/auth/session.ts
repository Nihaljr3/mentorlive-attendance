import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type CurrentUser = {
  id: string;
  employeeCode: string;
  fullName: string;
  accountType: "admin" | "employee";
  roleKey: string;
  isAdmin: boolean;
};

function todayIst(): string {
  // YYYY-MM-DD in Asia/Kolkata
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

/**
 * The logged-in user, checked against Supabase Auth (not just the cookie),
 * with profile and role read through RLS. Returns null if not logged in,
 * or if the account is inactive / past its last day.
 * Cached per request.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  return loadActiveUser(supabase, auth.user.id);
});

type ServerClient = Awaited<ReturnType<typeof createClient>>;

/** Profile + role for a signed-in user via RLS; null if inactive or past last day. */
export async function loadActiveUser(supabase: ServerClient, userId: string): Promise<CurrentUser | null> {
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, employee_code, full_name, account_type, is_active, exit_date, user_roles(roles(key, is_admin))")
    .eq("id", userId)
    .maybeSingle();

  if (!profile || !profile.is_active) return null;
  if (profile.exit_date && profile.exit_date < todayIst()) return null;

  // user_roles is one row per user (primary key), roles is its parent.
  const ur = profile.user_roles as unknown as { roles: { key: string; is_admin: boolean } | null } | null;
  const role = ur?.roles;
  if (!role) return null;

  return {
    id: profile.id,
    employeeCode: profile.employee_code,
    fullName: profile.full_name,
    accountType: profile.account_type as "admin" | "employee",
    roleKey: role.key,
    isAdmin: role.is_admin,
  };
}

/** Use at the top of every protected page / action. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/logout");
  return user;
}

export async function requireAdmin(): Promise<CurrentUser> {
  const user = await requireUser();
  if (!user.isAdmin) redirect("/");
  return user;
}

export function homePathFor(user: CurrentUser): string {
  return user.isAdmin ? "/admin" : "/me";
}
