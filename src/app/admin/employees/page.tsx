import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/session";
import { listPeople, roleLabel } from "@/lib/admin/queries";
import { formatDateTime } from "@/lib/dates";
import { PageHeader } from "@/components/ui/page-header";
import { KpiCard } from "@/components/ui/kpi-card";
import { Avatar } from "@/components/ui/avatar";
import { DataTable, type Column } from "@/components/ui/data-table";
import { buttonPrimary, cardClass } from "@/components/ui/styles";
import { IconLock, IconPlus, IconShield, IconUserOff, IconUsers } from "@/components/icons";
import type { Person } from "@/lib/admin/queries";
import { EmployeeDirectory } from "./employee-directory";
import { StatusBadges } from "./badges";

export const metadata: Metadata = { title: "Employees · MENTORLIVE Attendance" };

export default async function EmployeesPage() {
  await requireAdmin();
  const people = await listPeople();
  const employees = people.filter((p) => p.accountType === "employee");
  const admins = people.filter((p) => p.accountType === "admin");
  const active = employees.filter((p) => p.status !== "left").length;
  const former = employees.filter((p) => p.status === "left").length;
  const noPassword = employees.filter((p) => p.status !== "left" && (p.setup === "none" || p.setup === "expired" || p.setup === "pending")).length;

  const adminColumns: Column<Person>[] = [
    {
      key: "name",
      header: "Administrator",
      cell: (p) => (
        <Link href={`/admin/employees/${p.id}`} className="flex items-center gap-3">
          <Avatar name={p.fullName} />
          <span className="font-medium text-ink hover:text-brand">{p.fullName}</span>
        </Link>
      ),
    },
    { key: "id", header: "ID", cell: (p) => <span className="font-mono text-xs text-ink-muted">{p.code}</span> },
    { key: "role", header: "Role", cell: (p) => roleLabel(p.roleKey) },
    { key: "status", header: "Account status", cell: (p) => <StatusBadges p={p} /> },
    { key: "login", header: "Last login", cell: (p) => <span className="text-ink-muted">{p.lastSignIn ? formatDateTime(p.lastSignIn) : "Never"}</span> },
  ];

  return (
    <div>
      <PageHeader
        title="Employees"
        description="People who check in, take leave and appear in reports."
        actions={
          <Link href="/admin/employees/new" className={buttonPrimary}>
            <IconPlus className="h-4 w-4" /> Add employee
          </Link>
        }
      />

      <section aria-label="Totals" className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard label="Active employees" value={active} icon={<IconUsers />} tone="success" />
        <KpiCard label="Former employees" value={former} icon={<IconUserOff />} tone="neutral" hint="Records kept for 1 year" />
        <KpiCard label="Password not set" value={noPassword} icon={<IconLock />} tone="warning" hint="Waiting for first login" />
        <KpiCard label="Administrators" value={admins.length} icon={<IconShield />} tone="brand" />
      </section>

      <EmployeeDirectory people={employees} />

      <section className="mt-8" aria-labelledby="admins-heading">
        <h2 id="admins-heading" className="text-base font-semibold text-ink">
          Administrators
        </h2>
        <p className="mb-3 mt-0.5 text-sm text-ink-muted">Admin accounts are created with the setup script, not from this page.</p>
        <div className={`${cardClass} overflow-hidden`}>
          <DataTable
            caption="Administrators"
            columns={adminColumns}
            rows={admins}
            rowKey={(p) => p.id}
            renderMobile={(p) => (
              <Link href={`/admin/employees/${p.id}`} className="flex items-center gap-3">
                <Avatar name={p.fullName} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-ink">{p.fullName}</p>
                  <p className="text-xs text-ink-muted">
                    {p.code} · {roleLabel(p.roleKey)}
                  </p>
                </div>
              </Link>
            )}
          />
        </div>
      </section>
    </div>
  );
}
