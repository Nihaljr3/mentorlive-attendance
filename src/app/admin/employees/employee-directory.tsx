"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { Person } from "@/lib/admin/queries";
import { formatDateTime } from "@/lib/dates";
import { Avatar } from "@/components/ui/avatar";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/states";
import { FilterSelect, Pagination, SearchInput, paginate } from "@/components/ui/list-controls";
import { buttonPrimary, cardClass } from "@/components/ui/styles";
import { IconPlus, IconUsers } from "@/components/icons";
import { StatusBadges } from "./badges";

const PAGE_SIZE = 10;

const STATUS_FILTERS = [
  { value: "all", label: "All statuses" },
  { value: "active", label: "Active" },
  { value: "leaving", label: "Leaving soon" },
  { value: "left", label: "Former" },
  { value: "locked", label: "Locked" },
  { value: "nopass", label: "Password not set" },
];

function inStatus(p: Person, f: string) {
  switch (f) {
    case "active":
      return p.status === "active";
    case "leaving":
      return p.status === "leaving";
    case "left":
      return p.status === "left";
    case "locked":
      return Boolean(p.lockedUntil);
    case "nopass":
      return p.status !== "left" && (p.setup === "expired" || p.setup === "none" || p.setup === "pending");
    default:
      return true;
  }
}

export function EmployeeDirectory({ people }: { people: Person[] }) {
  const [query, setQuery] = useState("");
  const [dept, setDept] = useState("all");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);

  const departments = useMemo(() => {
    const names = [...new Set(people.map((p) => p.departmentName).filter((d): d is string => Boolean(d)))].sort();
    return [{ value: "all", label: "All departments" }, ...names.map((n) => ({ value: n, label: n }))];
  }, [people]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return people.filter(
      (p) =>
        (!q || p.fullName.toLowerCase().includes(q) || p.code.toLowerCase().includes(q) || (p.contactEmail ?? "").toLowerCase().includes(q)) &&
        (dept === "all" || p.departmentName === dept) &&
        inStatus(p, status),
    );
  }, [people, query, dept, status]);

  const pg = paginate(filtered, page, PAGE_SIZE);

  const columns: Column<Person>[] = [
    {
      key: "name",
      header: "Employee",
      cell: (p) => (
        <Link href={`/admin/employees/${p.id}`} className="flex items-center gap-3">
          <Avatar name={p.fullName} />
          <div className="min-w-0">
            <p className="truncate font-medium text-ink hover:text-brand">{p.fullName}</p>
            {p.designation || p.contactEmail ? <p className="truncate text-xs text-ink-muted">{p.designation ?? p.contactEmail}</p> : null}
          </div>
        </Link>
      ),
    },
    { key: "id", header: "ID", cell: (p) => <span className="font-mono text-xs text-ink-muted">{p.code}</span> },
    { key: "dept", header: "Department", cell: (p) => <span className="text-ink-muted">{p.departmentName ?? "—"}</span> },
    { key: "status", header: "Account status", cell: (p) => <StatusBadges p={p} /> },
    { key: "login", header: "Last login", cell: (p) => <span className="whitespace-nowrap text-ink-muted">{p.lastSignIn ? formatDateTime(p.lastSignIn) : "Never"}</span> },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      cell: (p) => (
        <Link href={`/admin/employees/${p.id}`} className="inline-flex h-9 items-center rounded-lg px-3 text-xs font-semibold text-brand hover:bg-brand-soft">
          View profile
        </Link>
      ),
    },
  ];

  return (
    <section className={cardClass} aria-label="Employee directory">
      <div className="flex flex-col gap-2 border-b border-line p-4 sm:flex-row sm:flex-wrap sm:items-center sm:p-5">
        <SearchInput value={query} onChange={(v) => { setQuery(v); setPage(1); }} placeholder="Search name, ID or email" label="Search employees" />
        <FilterSelect label="Department" value={dept} onChange={(v) => { setDept(v); setPage(1); }} options={departments} />
        <FilterSelect label="Status" value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={STATUS_FILTERS} />
      </div>
      <DataTable
        caption="Employees"
        columns={columns}
        rows={pg.rows}
        rowKey={(p) => p.id}
        empty={
          <EmptyState
            icon={<IconUsers />}
            title={people.length ? "No one matches" : "No employees yet"}
            description={people.length ? "Try a different search or clear the filters." : "Add your first employee to get started."}
            action={
              people.length ? undefined : (
                <Link href="/admin/employees/new" className={buttonPrimary}>
                  <IconPlus className="h-4 w-4" /> Add employee
                </Link>
              )
            }
          />
        }
        renderMobile={(p) => (
          <Link href={`/admin/employees/${p.id}`} className="block space-y-2">
            <div className="flex items-center gap-3">
              <Avatar name={p.fullName} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-ink">{p.fullName}</p>
                <p className="truncate text-xs text-ink-muted">
                  {p.code} · {p.departmentName ?? "No department"}
                </p>
              </div>
            </div>
            <StatusBadges p={p} />
            <p className="text-xs text-ink-muted">Last login: {p.lastSignIn ? formatDateTime(p.lastSignIn) : "Never"}</p>
          </Link>
        )}
      />
      <Pagination page={pg.page} pageCount={pg.pageCount} total={pg.total} pageSize={PAGE_SIZE} onPage={setPage} />
    </section>
  );
}
