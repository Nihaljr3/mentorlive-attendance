"use client";

import { ActionForm, Field, SelectField, SubmitButton, useFormResult } from "@/components/ui/form";
import { CopyLink } from "@/components/ui/copy-link";
import { buttonSecondary } from "@/components/ui/styles";
import type { FormAction } from "@/lib/forms";

type Details = {
  id: string;
  fullName: string;
  contactEmail: string | null;
  phone: string | null;
  departmentId: string | null;
  designation: string | null;
  joinDate: string;
};

export function EditDetailsForm({
  action,
  person,
  departments,
}: {
  action: FormAction;
  person: Details;
  departments: { id: string; name: string }[];
}) {
  return (
    <ActionForm action={action} className="space-y-4">
      <input type="hidden" name="id" value={person.id} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="full_name" label="Full name" required maxLength={120} defaultValue={person.fullName} className="sm:col-span-2" />
        <Field name="contact_email" label="Contact email" type="email" required maxLength={200} defaultValue={person.contactEmail ?? ""} />
        <Field name="phone" label="Phone" type="tel" maxLength={20} defaultValue={person.phone ?? ""} />
        <SelectField
          name="department_id"
          label="Department"
          required
          defaultValue={person.departmentId ?? ""}
          options={[{ value: "", label: "Choose…" }, ...departments.map((d) => ({ value: d.id, label: d.name }))]}
        />
        <Field name="designation" label="Designation" maxLength={100} defaultValue={person.designation ?? ""} />
        <Field name="join_date" label="Join date" type="date" required defaultValue={person.joinDate} />
      </div>
      <SubmitButton>Save details</SubmitButton>
    </ActionForm>
  );
}

export function LeaverForm({ action, id, exitDate, minDate }: { action: FormAction; id: string; exitDate: string | null; minDate: string }) {
  return (
    <div className="space-y-4">
      <ActionForm action={action} className="space-y-3" confirm="Save the last working day? Login stops after that day.">
        <input type="hidden" name="id" value={id} />
        <Field
          name="exit_date"
          label="Last working day"
          type="date"
          min={minDate}
          defaultValue={exitDate ?? ""}
          help="Login works until the end of this day (IST), then stops. Records are kept for 1 year."
          className="max-w-xs"
        />
        <SubmitButton>Save last working day</SubmitButton>
      </ActionForm>
      {exitDate ? (
        <ActionForm action={action} confirm="Remove the last working day and keep the account active?">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="exit_date" value="" />
          <SubmitButton className={buttonSecondary}>Remove last working day</SubmitButton>
        </ActionForm>
      ) : null}
    </div>
  );
}

export function ResendLinkForm({ action, id, name }: { action: FormAction; id: string; name: string }) {
  return (
    <ActionForm action={action} showMessage={false} className="space-y-3" confirm="Create a new setup link? Any older link stops working.">
      <input type="hidden" name="id" value={id} />
      <p className="text-sm text-ink-muted">
        Use this for a new employee whose link expired, or when someone forgets their password. They set a new password with it.
      </p>
      <SubmitButton className={buttonSecondary} pendingText="Creating…">
        Create new setup link
      </SubmitButton>
      <LinkResult name={name} />
    </ActionForm>
  );
}

function LinkResult({ name }: { name: string }) {
  const { state, pending } = useFormResult();
  if (pending || !state.message) return null;
  if (!state.ok || !state.data) {
    return (
      <p role="alert" className="rounded-lg border border-coral bg-[#fff1ef] px-3 py-2 text-sm text-brand-dark">
        {state.message}
      </p>
    );
  }
  return <CopyLink link={state.data.link} expires={state.data.expires} name={name} emailed={state.data.emailed} />;
}

export function UnlockForm({ action, id }: { action: FormAction; id: string }) {
  return (
    <ActionForm action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <SubmitButton pendingText="Unlocking…">Unlock now</SubmitButton>
    </ActionForm>
  );
}
