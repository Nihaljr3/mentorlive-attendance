import "server-only";
import { createClient } from "@/lib/supabase/server";
import { lastSignIns } from "@/lib/admin/provision";
import { todayIst } from "@/lib/dates";

export type Person = {
  id: string;
  code: string;
  fullName: string;
  accountType: "admin" | "employee";
  roleKey: string;
  contactEmail: string | null;
  phone: string | null;
  departmentId: string | null;
  departmentName: string | null;
  designation: string | null;
  joinDate: string;
  exitDate: string | null;
  isActive: boolean;
  status: "active" | "leaving" | "left";
  lockedUntil: string | null;
  setup: "pending" | "expired" | "done" | "none";
  setupExpiresAt: string | null;
  lastSignIn: string | null;
};

type Row = {
  id: string;
  employee_code: string;
  full_name: string;
  account_type: "admin" | "employee";
  contact_email: string | null;
  phone: string | null;
  department_id: string | null;
  designation: string | null;
  join_date: string;
  exit_date: string | null;
  is_active: boolean;
  departments: { name: string } | null;
  user_roles: { roles: { key: string } | null } | null;
};

const SELECT =
  "id, employee_code, full_name, account_type, contact_email, phone, department_id, designation, join_date, exit_date, is_active, departments(name), user_roles(roles(key))";

/** Everyone (admins and employees) with status, lock and setup state. Admin only (RLS). */
export async function listPeople(onlyId?: string): Promise<Person[]> {
  const supabase = await createClient();
  let q = supabase.from("profiles").select(SELECT).order("employee_code");
  if (onlyId) q = q.eq("id", onlyId);
  const { data: rows, error } = await q;
  if (error) throw new Error(error.message);
  const profiles = (rows ?? []) as unknown as Row[];
  if (!profiles.length) return [];

  const ids = profiles.map((p) => p.id);
  const codes = profiles.map((p) => p.employee_code);
  const now = new Date().toISOString();

  const [{ data: locks }, { data: tokens }, signIns] = await Promise.all([
    supabase.from("login_lockouts").select("employee_code, locked_until").in("employee_code", codes).gt("locked_until", now),
    supabase
      .from("setup_tokens")
      .select("user_id, expires_at, used_at, revoked_at, created_at")
      .in("user_id", ids)
      .order("created_at", { ascending: false }),
    lastSignIns(),
  ]);

  const lockByCode = new Map((locks ?? []).map((l) => [l.employee_code, l.locked_until as string]));
  const latestToken = new Map<string, { expires_at: string; used_at: string | null; revoked_at: string | null }>();
  const everUsed = new Set<string>();
  for (const t of tokens ?? []) {
    if (!latestToken.has(t.user_id)) latestToken.set(t.user_id, t);
    if (t.used_at) everUsed.add(t.user_id);
  }

  const today = todayIst();
  return profiles.map((p) => {
    const t = latestToken.get(p.id);
    let setup: Person["setup"] = everUsed.has(p.id) ? "done" : "none";
    if (t && !t.used_at && !t.revoked_at) setup = t.expires_at > now ? "pending" : everUsed.has(p.id) ? "done" : "expired";

    const status: Person["status"] =
      !p.is_active || (p.exit_date && p.exit_date < today) ? "left" : p.exit_date ? "leaving" : "active";

    return {
      id: p.id,
      code: p.employee_code,
      fullName: p.full_name,
      accountType: p.account_type,
      roleKey: p.user_roles?.roles?.key ?? (p.account_type === "admin" ? "admin" : "employee"),
      contactEmail: p.contact_email,
      phone: p.phone,
      departmentId: p.department_id,
      departmentName: p.departments?.name ?? null,
      designation: p.designation,
      joinDate: p.join_date,
      exitDate: p.exit_date,
      isActive: p.is_active,
      status,
      lockedUntil: lockByCode.get(p.employee_code) ?? null,
      setup,
      setupExpiresAt: t && !t.used_at && !t.revoked_at ? t.expires_at : null,
      lastSignIn: signIns.get(p.id) ?? null,
    };
  });
}

export async function activeDepartments() {
  const supabase = await createClient();
  const { data } = await supabase.from("departments").select("id, name").eq("is_active", true).order("name");
  return data ?? [];
}

export function roleLabel(roleKey: string) {
  return roleKey === "backup_admin" ? "Backup admin" : roleKey === "admin" ? "HR admin" : "Employee";
}

/** Leave, correction and on duty requests waiting for a decision (for the sidebar badge). Admin only (RLS). */
export async function pendingRequestCount(): Promise<number> {
  const supabase = await createClient();
  const [{ count: leave }, { count: corrections }, { count: onDuty }] = await Promise.all([
    supabase.from("leave_requests").select("id", { count: "exact", head: true }).eq("status", "pending"),
    supabase.from("correction_requests").select("id", { count: "exact", head: true }).eq("status", "pending"),
    supabase.from("on_duty_requests").select("id", { count: "exact", head: true }).eq("status", "pending"),
  ]);
  return (leave ?? 0) + (corrections ?? 0) + (onDuty ?? 0);
}
