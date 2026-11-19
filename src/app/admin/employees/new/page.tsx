import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/session";
import { activeDepartments } from "@/lib/admin/queries";
import { todayIst } from "@/lib/dates";
import { cardClass } from "@/components/ui/styles";
import { createEmployee } from "../actions";
import { NewEmployeeForm } from "./new-employee-form";

export const metadata: Metadata = { title: "Add employee · MENTORLIVE Attendance" };

export default async function NewEmployeePage() {
  await requireAdmin();
  const departments = await activeDepartments();

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-brand">Add employee</h1>
      <div className={cardClass}>
        {departments.length ? (
          <NewEmployeeForm action={createEmployee} departments={departments} today={todayIst()} />
        ) : (
          <p className="text-sm text-ink">
            Add at least one department first in{" "}
            <Link href="/admin/settings#departments" className="font-semibold text-brand underline">
              Settings
            </Link>
            .
          </p>
        )}
      </div>
    </div>
  );
}
