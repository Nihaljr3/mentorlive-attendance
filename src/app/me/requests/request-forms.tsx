"use client";

import { useEffect, useMemo, useState } from "react";
import { ActionForm, Field, FormSection, SelectField, SubmitButton, TextareaField, useFormResult } from "@/components/ui/form";
import { buttonSmall, errorClass, helpClass, labelClass } from "@/components/ui/styles";
import { IconInfo } from "@/components/icons";
import type { FormAction } from "@/lib/forms";

/** Working days between two dates, counting only working weekdays that are not holidays. */
function countWorkingDays(start: string, end: string, weekdays: number[], holidays: Set<string>): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end) || end < start) return 0;
  let n = 0;
  for (let t = Date.parse(`${start}T00:00:00Z`); t <= Date.parse(`${end}T00:00:00Z`) && n < 400; t += 86400000) {
    const d = new Date(t);
    const iso = ((d.getUTCDay() + 6) % 7) + 1;
    if (weekdays.includes(iso) && !holidays.has(d.toISOString().slice(0, 10))) n++;
  }
  return n;
}

// Clears the live-estimate state after a successful submit (the form itself is reset by ActionForm).
function ResetOnSuccess({ onReset }: { onReset: () => void }) {
  const { state } = useFormResult();
  useEffect(() => {
    if (state.ok) onReset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.at, state.ok]);
  return null;
}

function DocumentError() {
  const { state } = useFormResult();
  const err = state.fieldErrors?.document;
  return err ? <p className={errorClass}>{err}</p> : null;
}

export function LeaveForm({
  action,
  types,
  today,
  maxMb,
  weekdays,
  holidays,
}: {
  action: FormAction;
  types: { id: string; label: string }[];
  today: string;
  maxMb: number | null;
  weekdays: number[];
  holidays: string[];
}) {
  const [half, setHalf] = useState(false);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const holidaySet = useMemo(() => new Set(holidays), [holidays]);

  // Estimate shown while typing. The database works out the real figure when you submit.
  const estimate = half ? (start ? (countWorkingDays(start, start, weekdays, holidaySet) ? 0.5 : 0) : null) : start ? countWorkingDays(start, end || start, weekdays, holidaySet) : null;

  return (
    <ActionForm action={action} resetOnSuccess className="space-y-6">
      <ResetOnSuccess
        onReset={() => {
          setHalf(false);
          setStart("");
          setEnd("");
        }}
      />
      <FormSection title="Leave details">
        <SelectField
          name="leave_type_id"
          label="Leave category"
          required
          defaultValue=""
          options={[{ value: "", label: "Choose a category…" }, ...types.map((t) => ({ value: t.id, label: t.label }))]}
          className="sm:col-span-2"
        />
        <label className="inline-flex items-center gap-2 text-sm text-ink sm:col-span-2">
          <input
            type="checkbox"
            name="is_half_day"
            checked={half}
            onChange={(e) => setHalf(e.target.checked)}
            className="h-4 w-4 accent-[#512b81]"
          />
          Half day (counts as 0.5 day)
        </label>
        <Field
          name="start_date"
          label={half ? "Date" : "Start date"}
          type="date"
          required
          min={today}
          onChange={(e) => setStart(e.target.value)}
        />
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
          <Field
            name="end_date"
            label="End date"
            type="date"
            min={start || today}
            onChange={(e) => setEnd(e.target.value)}
            help="Leave empty for a single day."
          />
        )}
        <div className="flex items-start gap-2 rounded-lg bg-brand-soft/60 px-3 py-2.5 text-sm text-ink sm:col-span-2" aria-live="polite">
          <IconInfo className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
          <p>
            {estimate === null ? (
              "Choose the dates to see how many working days this covers."
            ) : estimate === 0 ? (
              "These dates have no working days (weekly off or holidays)."
            ) : (
              <>
                About <strong>{estimate} working day{estimate === 1 ? "" : "s"}</strong>. Sundays and public holidays are not counted; the system confirms the final number when you send it.
              </>
            )}
          </p>
        </div>
        <TextareaField name="reason" label="Reason" required maxLength={1000} className="sm:col-span-2" />
      </FormSection>

      <FormSection title="Supporting document" description="Optional." columns={1}>
        <div>
          <label htmlFor="document" className={labelClass}>
            Attach a file
          </label>
          <input
            id="document"
            name="document"
            type="file"
            accept="application/pdf,image/jpeg,image/png"
            className="mt-1 block w-full text-sm text-ink file:mr-3 file:h-10 file:cursor-pointer file:rounded-lg file:border file:border-line file:bg-surface file:px-3 file:text-sm file:font-medium file:text-brand hover:file:bg-brand-soft"
          />
          <p className={helpClass}>PDF, JPG or PNG{maxMb ? `, up to ${maxMb} MB` : ""}.</p>
          <DocumentError />
        </div>
      </FormSection>

      <div className="border-t border-line pt-5">
        <SubmitButton pendingText="Sending…">Submit leave request</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function CorrectionForm({ action, today, minDate }: { action: FormAction; today: string; minDate: string }) {
  return (
    <ActionForm action={action} resetOnSuccess className="space-y-6">
      <FormSection title="Which day">
        <Field name="work_date" label="Date" type="date" required min={minDate} max={today} />
      </FormSection>
      <FormSection title="Correct times" description="Enter only what needs fixing. Leave a time empty if it was right.">
        <Field name="check_in" label="Correct check-in time" type="time" />
        <Field name="check_out" label="Correct check-out time" type="time" help="For example the time you actually left." />
      </FormSection>
      <FormSection title="Explanation" columns={1}>
        <TextareaField name="reason" label="Reason" required maxLength={1000} />
      </FormSection>
      <div className="border-t border-line pt-5">
        <SubmitButton pendingText="Sending…">Submit correction request</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function CancelButton({ action, kind, id }: { action: FormAction; kind: "leave" | "correction"; id: string }) {
  return (
    <ActionForm
      action={action}
      confirm={{ title: "Cancel this request?", description: "It will no longer be sent for approval.", confirmLabel: "Cancel request", tone: "danger" }}
    >
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <SubmitButton className={buttonSmall} pendingText="Cancelling…">
        Cancel request
      </SubmitButton>
    </ActionForm>
  );
}
