"use client";

import { createContext, startTransition, useActionState, useContext, useEffect, useId, useRef, useState } from "react";
import type { ActionState, FormAction } from "@/lib/forms";
import { IconAlert, IconCheck, IconSpinner } from "@/components/icons";
import { buttonPrimary, errorClass, helpClass, inputClass, labelClass, textareaClass } from "./styles";
import { ConfirmDialog } from "./modal";

type Ctx = { state: ActionState; pending: boolean };
const FormCtx = createContext<Ctx>({ state: {}, pending: false });

export function useFormResult() {
  return useContext(FormCtx);
}

type Confirm = string | { title: string; description?: string; confirmLabel?: string; tone?: "primary" | "danger" };

/**
 * Form that posts to a server action and keeps what the user typed (React would otherwise
 * reset it). Shows the result message.
 *  - resetOnSuccess: clear the fields after a successful submit (e.g. "add" forms).
 *  - confirm: ask in a dialog before sending (sensitive or hard-to-undo changes).
 */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess = false,
  showMessage = true,
  confirm,
}: {
  action: FormAction;
  children: React.ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  showMessage?: boolean;
  confirm?: Confirm;
}) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(action, {});
  const ref = useRef<HTMLFormElement>(null);
  const [asking, setAsking] = useState<FormData | null>(null);

  useEffect(() => {
    if (state.ok && resetOnSuccess) ref.current?.reset();
  }, [state.at, state.ok, resetOnSuccess]);

  function send(fd: FormData) {
    startTransition(() => formAction(fd));
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // include the clicked button's name/value (e.g. Approve vs Reject)
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const fd = new FormData(e.currentTarget, submitter);
    if (confirm) setAsking(fd);
    else send(fd);
  }

  const c = typeof confirm === "string" ? { title: confirm } : confirm;

  return (
    <FormCtx.Provider value={{ state, pending }}>
      <form ref={ref} onSubmit={onSubmit} className={className} noValidate>
        {children}
        {showMessage ? <FormMessage /> : null}
      </form>
      {c ? (
        <ConfirmDialog
          open={asking !== null}
          title={c.title}
          description={"description" in c ? c.description : undefined}
          confirmLabel={"confirmLabel" in c && c.confirmLabel ? c.confirmLabel : "Confirm"}
          tone={"tone" in c && c.tone ? c.tone : "primary"}
          onCancel={() => setAsking(null)}
          onConfirm={() => {
            if (asking) send(asking);
            setAsking(null);
          }}
        />
      ) : null}
    </FormCtx.Provider>
  );
}

export function FormMessage() {
  const { state, pending } = useFormResult();
  if (pending || !state.message) return null;
  return (
    <p
      role={state.ok ? "status" : "alert"}
      className={`mt-4 flex items-start gap-2 rounded-lg px-3 py-2.5 text-sm text-brand-dark ${
        state.ok ? "bg-success-soft" : "bg-danger-soft"
      }`}
    >
      {state.ok ? <IconCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" /> : <IconAlert className="mt-0.5 h-4 w-4 shrink-0 text-danger" />}
      <span>{state.message}</span>
    </p>
  );
}

export function SubmitButton({ children, pendingText, className }: { children: React.ReactNode; pendingText?: string; className?: string }) {
  const { pending } = useFormResult();
  return (
    <button type="submit" disabled={pending} className={className ?? buttonPrimary}>
      {pending ? <IconSpinner className="h-4 w-4" /> : null}
      {pending ? (pendingText ?? "Saving…") : children}
    </button>
  );
}

function FieldError({ name, id }: { name: string; id?: string }) {
  const { state } = useFormResult();
  const msg = state.fieldErrors?.[name];
  if (!msg) return null;
  return (
    <p id={id ? `${id}-error` : undefined} className={errorClass}>
      {msg}
    </p>
  );
}

type InputProps = React.InputHTMLAttributes<HTMLInputElement> & {
  name: string;
  label: string;
  help?: string;
};

export function Field({ name, label, help, className, ...rest }: InputProps) {
  const { state } = useFormResult();
  const invalid = Boolean(state.fieldErrors?.[name]);
  const autoId = useId();
  const id = rest.id ?? `f-${name}-${autoId}`;
  return (
    <div className={className}>
      <label htmlFor={id} className={labelClass}>
        {label}
        {rest.required ? <span className="text-ink-muted"> *</span> : null}
      </label>
      <input
        id={id}
        name={name}
        aria-invalid={invalid}
        aria-describedby={`${id}-help ${id}-error`}
        className={`${inputClass} mt-1`}
        {...rest}
      />
      {help ? (
        <p id={`${id}-help`} className={helpClass}>
          {help}
        </p>
      ) : null}
      <FieldError name={name} id={id} />
    </div>
  );
}

export function TextareaField({
  name,
  label,
  help,
  className,
  rows = 3,
  ...rest
}: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { name: string; label: string; help?: string }) {
  const { state } = useFormResult();
  const autoId = useId();
  const id = rest.id ?? `f-${name}-${autoId}`;
  return (
    <div className={className}>
      <label htmlFor={id} className={labelClass}>
        {label}
        {rest.required ? <span className="text-ink-muted"> *</span> : null}
      </label>
      <textarea
        id={id}
        name={name}
        rows={rows}
        aria-invalid={Boolean(state.fieldErrors?.[name])}
        aria-describedby={`${id}-help ${id}-error`}
        className={`${textareaClass} mt-1`}
        {...rest}
      />
      {help ? (
        <p id={`${id}-help`} className={helpClass}>
          {help}
        </p>
      ) : null}
      <FieldError name={name} id={id} />
    </div>
  );
}

export function SelectField({
  name,
  label,
  help,
  options,
  className,
  ...rest
}: React.SelectHTMLAttributes<HTMLSelectElement> & {
  name: string;
  label: string;
  help?: string;
  options: { value: string; label: string }[];
}) {
  const { state } = useFormResult();
  const autoId = useId();
  const id = rest.id ?? `f-${name}-${autoId}`;
  return (
    <div className={className}>
      <label htmlFor={id} className={labelClass}>
        {label}
        {rest.required ? <span className="text-ink-muted"> *</span> : null}
      </label>
      <select id={id} name={name} aria-invalid={Boolean(state.fieldErrors?.[name])} className={`${inputClass} mt-1`} {...rest}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {help ? <p className={helpClass}>{help}</p> : null}
      <FieldError name={name} id={id} />
    </div>
  );
}

export function CheckboxGroup({
  name,
  label,
  help,
  options,
  defaultValues,
}: {
  name: string;
  label: string;
  help?: string;
  options: { value: string; label: string }[];
  defaultValues: string[];
}) {
  return (
    <fieldset>
      <legend className={labelClass}>{label}</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((o) => (
          <label
            key={o.value}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-line bg-surface px-3 text-sm text-ink transition has-[:checked]:border-brand has-[:checked]:bg-brand-soft"
          >
            <input type="checkbox" name={name} value={o.value} defaultChecked={defaultValues.includes(o.value)} className="h-4 w-4 accent-[#512b81]" />
            {o.label}
          </label>
        ))}
      </div>
      {help ? <p className={helpClass}>{help}</p> : null}
      <FieldError name={name} />
    </fieldset>
  );
}

/** Groups related fields under a small heading. Two columns from the sm breakpoint. */
export function FormSection({
  title,
  description,
  children,
  columns = 2,
}: {
  title?: string;
  description?: string;
  children: React.ReactNode;
  columns?: 1 | 2;
}) {
  return (
    <fieldset className="min-w-0">
      {title ? (
        <legend className="mb-3">
          <span className="block text-sm font-semibold text-ink">{title}</span>
          {description ? <span className="mt-0.5 block text-xs font-normal text-ink-muted">{description}</span> : null}
        </legend>
      ) : null}
      <div className={`grid gap-4 ${columns === 2 ? "sm:grid-cols-2" : ""}`}>{children}</div>
    </fieldset>
  );
}
