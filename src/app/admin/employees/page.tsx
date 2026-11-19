import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/session";
import { listPeople, roleLabel } from "@/lib/admin/queries";
import { formatDateTime } from "@/lib/dates";
import { buttonPrimary, cardClass } from "@/components/ui/styles";
import { StatusBadges } from "./badges";

export const metadata: Metadata = { title: "Employees · MENTORLIVE Attendance" };

export default async function EmployeesPage() {
  await requireAdmin();
  const people = await listPeople();
  const employees = people.filter((p) => p.accountType === "employee");
  const admins = people.filter((p) => p.accountType === "admin");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-brand">Employees</h1>
          <p className="mt-1 text-sm text-ink-muted">
            {employees.filter((p) => p.status !== "left").length} active · {employees.filter((p) => p.status === "left").length} left
          </p>
        </div>
        <Link href="/admin/employees/new" className={buttonPrimary}>
          Add employee
        </Link>
      </div>

      <PeopleList people={employees} empty="No employees yet. Use “Add employee” to create the first one." />

      <section>
        <h2 className="text-lg font-semibold text-brand">Admins</h2>
        <p className="mb-3 text-sm text-ink-muted">Admin accounts are created with the setup script, not from here.</p>
        <PeopleList people={admins} empty="No admins." />
      </section>
    </div>
  );
}

function PeopleList({ people, empty }: { people: Awaited<ReturnType<typeof listPeople>>; empty: string }) {
  if (!people.length) return <p className={`${cardClass} text-sm text-ink-muted`}>{empty}</p>;
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
      {people.map((p) => (
        <li key={p.id}>
          <Link
            href={`/admin/employees/${p.id}`}
            className="flex flex-col gap-2 px-4 py-3 transition hover:bg-brand-soft sm:flex-row sm:items-center sm:gap-4"
          >
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-ink">
                {p.fullName} <span className="ml-1 text-sm font-medium text-brand">{p.code}</span>
              </p>
              <p className="text-sm text-ink-muted">
                {[p.accountType === "admin" ? roleLabel(p.roleKey) : p.designation, p.departmentName].filter(Boolean).join(" · ") ||
                  "—"}
              </p>
            </div>
            <StatusBadges p={p} />
            <p className="text-xs text-ink-muted sm:w-44 sm:text-right">
              Last login: {p.lastSignIn ? formatDateTime(p.lastSignIn) : "never"}
            </p>
          </Link>
        </li>
      ))}
    </ul>
  );
}
