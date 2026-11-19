"use client";

import Link from "next/link";
import { ActionForm, Field, SelectField, SubmitButton, useFormResult } from "@/components/ui/form";
import { CopyLink } from "@/components/ui/copy-link";
import { buttonSecondary } from "@/components/ui/styles";
import type { FormAction } from "@/lib/forms";

export function NewEmployeeForm({
  action,
  departments,
  today,
}: {
  action: FormAction;
  departments: { id: string; name: string }[];
  today: string;
}) {
  return (
    <ActionForm action={action} resetOnSuccess showMessage={false} className="space-y-5">
      <Created />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="full_name" label="Full name" required maxLength={120} autoComplete="off" className="sm:col-span-2" />
        <Field
          name="contact_email"
          label="Contact email"
          type="email"
          required
          maxLength={200}
          autoComplete="off"
          help="Their own email. Used for the setup link and notifications."
        />
        <Field name="phone" label="Phone" type="tel" maxLength={20} autoComplete="off" />
        <SelectField
          name="department_id"
          label="Department"
          required
          defaultValue=""
          options={[{ value: "", label: "Choose…" }, ...departments.map((d) => ({ value: d.id, label: d.name }))]}
        />
        <Field name="designation" label="Designation" maxLength={100} autoComplete="off" />
        <Field name="join_date" label="Join date" type="date" required defaultValue={today} />
      </div>
      <p className="text-sm text-ink-muted">The employee code (MLE-…) is assigned automatically.</p>
      <ErrorMessage />
      <div className="flex flex-wrap gap-3">
        <SubmitButton pendingText="Creating…">Create employee</SubmitButton>
        <Link href="/admin/employees" className={buttonSecondary}>
          Back to list
        </Link>
      </div>
    </ActionForm>
  );
}

function Created() {
  const { state, pending } = useFormResult();
  if (pending || !state.ok || !state.data) return null;
  return (
    <div className="space-y-3" role="status">
      <p className="text-base font-semibold text-brand">
        {state.data.name} created with code <span className="text-brand-dark">{state.data.code}</span>.
      </p>
      <CopyLink link={state.data.link} expires={state.data.expires} name={state.data.name} emailed={state.data.emailed} />
      <Link href={`/admin/employees/${state.data.userId}`} className="inline-block text-sm font-semibold text-brand underline">
        Open {state.data.code}
      </Link>
      <hr className="border-line" />
      <p className="text-sm text-ink-muted">Add another employee:</p>
    </div>
  );
}

function ErrorMessage() {
  const { state, pending } = useFormResult();
  if (pending || state.ok || !state.message) return null;
  return (
    <p role="alert" className="rounded-lg border border-coral bg-[#fff1ef] px-3 py-2 text-sm text-brand-dark">
      {state.message}
    </p>
  );
}
