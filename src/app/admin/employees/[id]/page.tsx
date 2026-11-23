import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/session";
import { activeDepartments, listPeople, roleLabel } from "@/lib/admin/queries";
import { formatDate, formatDateTime } from "@/lib/dates";
import { PageHeader, SectionHeading } from "@/components/ui/page-header";
import { Avatar } from "@/components/ui/avatar";
import { cardClass } from "@/components/ui/styles";
import { IconAlert, IconChevronLeft, IconMail, IconMapPin } from "@/components/icons";
import { resendSetupLink, setLeaverDate, unlockAccount, updateEmployee } from "../actions";
import { StatusBadges } from "../badges";
import { EditDetailsForm, LeaverForm, ResendLinkForm, UnlockForm } from "./person-forms";

export const metadata: Metadata = { title: "Profile · MENTORLIVE Attendance" };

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
    <div>
      <Link href="/admin/employees" className="mb-3 inline-flex items-center gap-1 text-sm font-medium text-ink-muted hover:text-brand">
        <IconChevronLeft className="h-4 w-4" /> All employees
      </Link>

      <PageHeader title={person.fullName} description={`${person.code} · ${roleLabel(person.roleKey)}${person.departmentName ? ` · ${person.departmentName}` : ""}`} />

      <div className="grid gap-6 lg:grid-cols-3">
        {/* left column: profile and details */}
        <div className="space-y-6 lg:col-span-2">
          {person.lockedUntil ? (
            <section className={`${cardClass} border-danger p-4 sm:p-5`} role="alert">
              <h2 className="flex items-center gap-2 text-base font-semibold text-ink">
                <IconAlert className="h-5 w-5 text-danger" /> Account locked
              </h2>
              <p className="mb-3 mt-1 text-sm text-ink-muted">
                Too many wrong passwords. It unlocks by itself at {formatDateTime(person.lockedUntil)} IST, or you can unlock it now.
              </p>
              <UnlockForm action={unlockAccount} id={person.id} />
            </section>
          ) : null}

          <section className={`${cardClass} p-4 sm:p-6`} aria-labelledby="details-heading">
            <div className="mb-5">
              <SectionHeading title="Profile details" description="The employee code and role cannot be changed." />
            </div>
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

          {!isMe ? (
            <section className={`${cardClass} p-4 sm:p-6`} aria-labelledby="leaving-heading">
              <div className="mb-4">
                <SectionHeading title="Leaving" description="Set a last working day when someone leaves. Their records are kept for 1 year." />
              </div>
              <LeaverForm action={setLeaverDate} id={person.id} exitDate={person.exitDate} minDate={person.joinDate} />
            </section>
          ) : (
            <p className="text-sm text-ink-muted">You cannot change your own leaving date or setup link. Ask the other admin.</p>
          )}
        </div>

        {/* right column: account summary and password link (shown first on phones) */}
        <div className="order-first space-y-6 lg:order-none">
          <section className={`${cardClass} p-4 sm:p-5`} aria-label="Account summary">
            <div className="flex items-center gap-3">
              <Avatar name={person.fullName} size="lg" />
              <div className="min-w-0">
                <p className="truncate font-semibold text-ink">{person.fullName}</p>
                <p className="font-mono text-xs text-ink-muted">{person.code}</p>
              </div>
            </div>
            <div className="mt-4">
              <StatusBadges p={person} />
            </div>
            <dl className="mt-4 space-y-3 border-t border-line pt-4 text-sm">
              <div className="flex items-start gap-2">
                <IconMail className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" />
                <div className="min-w-0">
                  <dt className="text-xs text-ink-muted">Contact email</dt>
                  <dd className="break-words font-medium text-ink">{person.contactEmail ?? "—"}</dd>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <IconMapPin className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" />
                <div>
                  <dt className="text-xs text-ink-muted">Department</dt>
                  <dd className="font-medium text-ink">{person.departmentName ?? "—"}</dd>
                </div>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Joined</dt>
                <dd className="font-medium text-ink">{formatDate(person.joinDate)}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Last working day</dt>
                <dd className="font-medium text-ink">{person.exitDate ? formatDate(person.exitDate) : "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Last login</dt>
                <dd className="font-medium text-ink">{person.lastSignIn ? formatDateTime(person.lastSignIn) : "Never"}</dd>
              </div>
            </dl>
          </section>

          {!isMe && person.status !== "left" ? (
            <section className={`${cardClass} p-4 sm:p-5`} aria-labelledby="link-heading">
              <SectionHeading title="Setup link / password reset" />
              {person.setup === "pending" && person.setupExpiresAt ? (
                <p className="mb-3 mt-2 text-sm text-ink">A setup link was sent and is valid until {formatDateTime(person.setupExpiresAt)} IST.</p>
              ) : null}
              <div className="mt-3">
                <ResendLinkForm action={resendSetupLink} id={person.id} name={person.fullName} />
              </div>
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}
