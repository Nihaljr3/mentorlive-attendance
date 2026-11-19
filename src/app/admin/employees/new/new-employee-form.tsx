"use client";

import Link from "next/link";
import { ActionForm, Field, FormSection, SelectField, SubmitButton, useFormResult } from "@/components/ui/form";
import { CopyLink } from "@/components/ui/copy-link";
import { buttonSecondary } from "@/components/ui/styles";
import { IconCheck } from "@/components/icons";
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
    <ActionForm action={action} resetOnSuccess showMessage={false} className="space-y-6">
      <Created />
      <FormSection title="Personal details" description="How the person is identified and contacted.">
        <Field name="full_name" label="Full name" required maxLength={120} autoComplete="off" className="sm:col-span-2" />
        <Field
          name="contact_email"
          label="Contact email"
          type="email"
          required
          maxLength={200}
          autoComplete="off"
          help="Their own email, used for the setup link and notifications."
        />
        <Field name="phone" label="Phone" type="tel" maxLength={20} autoComplete="off" />
      </FormSection>

      <FormSection title="Employment" description="Where the person works and from when.">
        <SelectField
          name="department_id"
          label="Department"
          required
          defaultValue=""
          options={[{ value: "", label: "Choose a department…" }, ...departments.map((d) => ({ value: d.id, label: d.name }))]}
        />
        <Field name="designation" label="Designation" maxLength={100} autoComplete="off" />
        <Field name="join_date" label="Join date" type="date" required defaultValue={today} />
      </FormSection>

      <ErrorMessage />
      <div className="flex flex-wrap gap-3 border-t border-line pt-5">
        <SubmitButton pendingText="Creating…">Create employee</SubmitButton>
        <Link href="/admin/employees" className={buttonSecondary}>
          Cancel
        </Link>
      </div>
    </ActionForm>
  );
}

function Created() {
  const { state, pending } = useFormResult();
  if (pending || !state.ok || !state.data) return null;
  return (
    <div className="space-y-3 rounded-xl border border-success/40 bg-success-soft p-4" role="status">
      <p className="flex items-center gap-2 text-sm font-semibold text-brand-dark">
        <IconCheck className="h-5 w-5 text-success" />
        {state.data.name} was created with code {state.data.code}.
      </p>
      <CopyLink link={state.data.link} expires={state.data.expires} name={state.data.name} emailed={state.data.emailed} />
      <Link href={`/admin/employees/${state.data.userId}`} className="inline-block text-sm font-semibold text-brand hover:underline">
        Open {state.data.code}
      </Link>
      <p className="text-xs text-ink-muted">The form is ready for the next employee below.</p>
    </div>
  );
}

function ErrorMessage() {
  const { state, pending } = useFormResult();
  if (pending || state.ok || !state.message) return null;
  return (
    <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2.5 text-sm text-brand-dark">
      {state.message}
    </p>
  );
}
