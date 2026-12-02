"use client";

import { useEffect, useMemo, useState } from "react";
import { ActionForm, Field, FormSection, SelectField, SubmitButton, TextareaField, useFormResult } from "@/components/ui/form";
import { buttonSmall, errorClass, helpClass, labelClass } from "@/components/ui/styles";
import { IconInfo } from "@/components/icons";
import type { FormAction } from "@/lib/forms";
import { countWorkingDays } from "@/lib/working-days";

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

export function OnDutyForm({
  action,
  types,
  minDate,
  weekdays,
  holidays,
}: {
  action: FormAction;
  types: { id: string; name: string }[];
  minDate: string;
  weekdays: number[];
  holidays: string[];
}) {
  const [unit, setUnit] = useState<"days" | "hours">("days");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const holidaySet = useMemo(() => new Set(holidays), [holidays]);

  // Estimate shown while typing. The database works out the real figure when you submit.
  let estimate: string;
  if (unit === "days") {
    const n = start ? countWorkingDays(start, end || start, weekdays, holidaySet) : null;
    estimate =
      n === null
        ? "Choose the dates to see how many working days this covers."
        : n === 0
          ? "These dates have no working days (weekly off or holidays)."
          : `About ${n} working day${n === 1 ? "" : "s"}. On duty does not use your leave balance.`;
  } else {
    const mins = from && to && to > from ? (Number(to.slice(0, 2)) * 60 + Number(to.slice(3))) - (Number(from.slice(0, 2)) * 60 + Number(from.slice(3))) : null;
    estimate =
      mins === null
        ? "Choose the date and times. The hours count toward your working time that day."
        : `${Math.floor(mins / 60)}h${mins % 60 ? ` ${mins % 60}m` : ""} on duty. These hours count toward your working time that day.`;
  }

  return (
    <ActionForm action={action} resetOnSuccess className="space-y-6">
      <ResetOnSuccess
        onReset={() => {
          setUnit("days");
          setStart("");
          setEnd("");
          setFrom("");
          setTo("");
        }}
      />
      <FormSection title="On duty details">
        <SelectField
          name="duty_type_id"
          label="On duty type"
          required
          defaultValue=""
          options={[{ value: "", label: "Choose a type…" }, ...types.map((t) => ({ value: t.id, label: t.name }))]}
        />
        <fieldset className="min-w-0">
          <legend className={labelClass}>
            Units<span className="text-ink-muted"> *</span>
          </legend>
          <div className="mt-1 grid grid-cols-2 gap-1 rounded-lg border border-line bg-canvas p-1" role="radiogroup">
            {(["days", "hours"] as const).map((u) => (
              <label
                key={u}
                className={`flex h-9 cursor-pointer items-center justify-center rounded-md text-sm font-medium transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand ${
                  unit === u ? "bg-surface text-brand shadow-sm" : "text-ink-muted hover:text-ink"
                }`}
              >
                <input type="radio" name="unit" value={u} checked={unit === u} onChange={() => setUnit(u)} className="sr-only" />
                {u === "days" ? "Days" : "Hours"}
              </label>
            ))}
          </div>
        </fieldset>
        <Field
          name="start_date"
          label={unit === "hours" ? "Date" : "Start date"}
          type="date"
          required
          min={minDate}
          onChange={(e) => setStart(e.target.value)}
        />
        {unit === "days" ? (
          <Field
            name="end_date"
            label="End date"
            type="date"
            min={start || minDate}
            onChange={(e) => setEnd(e.target.value)}
            help="Leave empty for a single day."
          />
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <Field name="start_time" label="From" type="time" required onChange={(e) => setFrom(e.target.value)} />
            <Field name="end_time" label="To" type="time" required min={from || undefined} onChange={(e) => setTo(e.target.value)} />
          </div>
        )}
        <div className="flex items-start gap-2 rounded-lg bg-brand-soft/60 px-3 py-2.5 text-sm text-ink sm:col-span-2" aria-live="polite">
          <IconInfo className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
          <p>{estimate}</p>
        </div>
        <TextareaField
          name="reason"
          label="Reason"
          required
          maxLength={1000}
          className="sm:col-span-2"
          placeholder="For example: meeting with the client at their office in Calicut."
        />
      </FormSection>
      <div className="border-t border-line pt-5">
        <SubmitButton pendingText="Sending…">Submit on duty request</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function CancelButton({ action, kind, id }: { action: FormAction; kind: "leave" | "correction" | "on_duty"; id: string }) {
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
