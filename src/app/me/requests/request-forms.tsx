"use client";

import { useState } from "react";
import { ActionForm, Field, SelectField, SubmitButton, useFormResult } from "@/components/ui/form";
import { buttonSmall, helpClass, inputClass, labelClass } from "@/components/ui/styles";
import type { FormAction } from "@/lib/forms";

function ReasonField() {
  const { state } = useFormResult();
  const err = state.fieldErrors?.reason;
  return (
    <div>
      <label htmlFor="reason" className={labelClass}>
        Reason <span className="text-ink-muted">*</span>
      </label>
      <textarea
        id="reason"
        name="reason"
        required
        maxLength={1000}
        rows={3}
        aria-invalid={Boolean(err)}
        className={`${inputClass} h-auto py-2`}
      />
      {err ? <p className="mt-1 text-sm font-medium text-brand-dark">{err}</p> : null}
    </div>
  );
}

export function LeaveForm({
  action,
  types,
  today,
  maxMb,
}: {
  action: FormAction;
  types: { id: string; label: string }[];
  today: string;
  maxMb: number | null;
}) {
  const [half, setHalf] = useState(false);
  return (
    <ActionForm action={action} resetOnSuccess className="space-y-4">
      <SelectField
        name="leave_type_id"
        label="Leave type"
        required
        defaultValue=""
        options={[{ value: "", label: "Choose…" }, ...types.map((t) => ({ value: t.id, label: t.label }))]}
      />
      <label className="inline-flex items-center gap-2 text-sm text-ink">
        <input
          type="checkbox"
          name="is_half_day"
          checked={half}
          onChange={(e) => setHalf(e.target.checked)}
          className="h-4 w-4 accent-[#512b81]"
        />
        Half day (0.5 day)
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="start_date" label={half ? "Date" : "From"} type="date" required min={today} />
        {half ? (
          <SelectField
            name="half_day_session"
            label="Which half"
            required
            defaultValue=""
            options={[
              { value: "", label: "Choose…" },
              { value: "morning", label: "Morning off (come after lunch)" },
              { value: "afternoon", label: "Afternoon off (leave after 1 PM)" },
            ]}
          />
        ) : (
          <Field name="end_date" label="To" type="date" min={today} help="Leave empty for one day. Sundays and holidays are not counted." />
        )}
      </div>
      <ReasonField />
      <div>
        <label htmlFor="document" className={labelClass}>
          Supporting document (optional)
        </label>
        <input
          id="document"
          name="document"
          type="file"
          accept="application/pdf,image/jpeg,image/png"
          className="mt-1 block w-full text-sm text-ink file:mr-3 file:h-10 file:rounded-lg file:border file:border-line file:bg-white file:px-3 file:text-sm file:font-medium file:text-brand"
        />
        <p className={helpClass}>PDF, JPG or PNG{maxMb ? `, up to ${maxMb} MB` : ""}.</p>
        <DocError />
      </div>
      <SubmitButton pendingText="Sending…">Request leave</SubmitButton>
    </ActionForm>
  );
}

function DocError() {
  const { state } = useFormResult();
  const err = state.fieldErrors?.document;
  return err ? <p className="mt-1 text-sm font-medium text-brand-dark">{err}</p> : null;
}

export function CorrectionForm({ action, today, minDate }: { action: FormAction; today: string; minDate: string }) {
  return (
    <ActionForm action={action} resetOnSuccess className="space-y-4">
      <Field name="work_date" label="Date" type="date" required min={minDate} max={today} className="max-w-xs" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="check_in" label="Correct check-in time" type="time" help="Leave empty if it was right." />
        <Field name="check_out" label="Correct check-out time" type="time" help="e.g. the time you actually left." />
      </div>
      <ReasonField />
      <SubmitButton pendingText="Sending…">Request correction</SubmitButton>
    </ActionForm>
  );
}

export function CancelButton({ action, kind, id }: { action: FormAction; kind: "leave" | "correction"; id: string }) {
  return (
    <ActionForm action={action} confirm="Cancel this request?">
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <SubmitButton className={buttonSmall} pendingText="Cancelling…">
        Cancel
      </SubmitButton>
    </ActionForm>
  );
}
