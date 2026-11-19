import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/session";
import { activeDepartments, listPeople, roleLabel } from "@/lib/admin/queries";
import { formatDate, formatDateTime } from "@/lib/dates";
import { cardClass } from "@/components/ui/styles";
import { resendSetupLink, setLeaverDate, unlockAccount, updateEmployee } from "../actions";
import { StatusBadges } from "../badges";
import { EditDetailsForm, LeaverForm, ResendLinkForm, UnlockForm } from "./person-forms";

export const metadata: Metadata = { title: "Employee · MENTORLIVE Attendance" };

export default async function PersonPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireAdmin();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const [person] = await listPeople(id);
  if (!person) notFound();
  const departments = await activeDepartments();
  // keep an inactive current department selectable
  if (person.departmentId && !departments.some((d) => d.id === person.departmentId)) {
    departments.push({ id: person.departmentId, name: `${person.departmentName} (inactive)` });
  }
  const isMe = person.id === me.id;

  return (
    <div className="space-y-5">
      <Link href="/admin/employees" className="text-sm font-semibold text-brand underline">
        ← All employees
      </Link>

      <div className={cardClass}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-brand">{person.fullName}</h1>
            <p className="mt-1 text-lg font-semibold tracking-wide text-brand-dark">{person.code}</p>
            <p className="text-sm text-ink-muted">{roleLabel(person.roleKey)}</p>
          </div>
          <StatusBadges p={person} />
        </div>
        <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-ink-muted">Joined</dt>
            <dd className="font-medium text-ink">{formatDate(person.joinDate)}</dd>
          </div>
          <div>
            <dt className="text-ink-muted">Last working day</dt>
            <dd className="font-medium text-ink">{person.exitDate ? formatDate(person.exitDate) : "—"}</dd>
          </div>
          <div>
            <dt className="text-ink-muted">Last login</dt>
            <dd className="font-medium text-ink">{person.lastSignIn ? formatDateTime(person.lastSignIn) : "Never"}</dd>
          </div>
        </dl>
      </div>

      {person.lockedUntil ? (
        <section className={`${cardClass} border-coral`}>
          <h2 className="text-lg font-semibold text-brand">Account locked</h2>
          <p className="mb-3 mt-1 text-sm text-ink">
            Too many wrong passwords. It unlocks by itself at {formatDateTime(person.lockedUntil)} IST.
          </p>
          <UnlockForm action={unlockAccount} id={person.id} />
        </section>
      ) : null}

      <section className={cardClass}>
        <h2 className="mb-4 text-lg font-semibold text-brand">Details</h2>
        <EditDetailsForm
          action={updateEmployee}
          departments={departments}
          person={{
            id: person.id,
            fullName: person.fullName,
            contactEmail: person.contactEmail,
            phone: person.phone,
            departmentId: person.departmentId,
            designation: person.designation,
            joinDate: person.joinDate,
          }}
        />
      </section>

      {!isMe && person.status !== "left" ? (
        <section className={cardClass}>
          <h2 className="mb-1 text-lg font-semibold text-brand">Setup link / password reset</h2>
          {person.setup === "pending" && person.setupExpiresAt ? (
            <p className="mb-3 text-sm text-ink">A setup link was sent and is valid until {formatDateTime(person.setupExpiresAt)} IST.</p>
          ) : null}
          <ResendLinkForm action={resendSetupLink} id={person.id} name={person.fullName} />
        </section>
      ) : null}

      {!isMe ? (
        <section className={cardClass}>
          <h2 className="mb-3 text-lg font-semibold text-brand">Leaving</h2>
          <LeaverForm action={setLeaverDate} id={person.id} exitDate={person.exitDate} minDate={person.joinDate} />
        </section>
      ) : (
        <p className="text-sm text-ink-muted">You cannot change your own leaving date or setup link. Ask the other admin.</p>
      )}
    </div>
  );
}
