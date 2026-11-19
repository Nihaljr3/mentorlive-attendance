"use client";

import { createContext, startTransition, useActionState, useContext, useEffect, useId, useRef } from "react";
import type { ActionState, FormAction } from "@/lib/forms";
import { buttonPrimary, helpClass, inputClass, labelClass } from "./styles";

type Ctx = { state: ActionState; pending: boolean };
const FormCtx = createContext<Ctx>({ state: {}, pending: false });

export function useFormResult() {
  return useContext(FormCtx);
}

/**
 * Form that posts to a server action and keeps what the user typed
 * (React would otherwise reset it). Shows the result message.
 * resetOnSuccess: clear the fields after a successful submit (e.g. "add" forms).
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
  confirm?: string;
}) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(action, {});
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok && resetOnSuccess) ref.current?.reset();
  }, [state.at, state.ok, resetOnSuccess]);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (confirm && !window.confirm(confirm)) return;
    // include the clicked button's name/value (e.g. Approve vs Reject)
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const fd = new FormData(e.currentTarget, submitter);
    startTransition(() => formAction(fd));
  }

  return (
    <FormCtx.Provider value={{ state, pending }}>
      <form ref={ref} onSubmit={onSubmit} className={className} noValidate>
        {children}
        {showMessage ? <FormMessage /> : null}
      </form>
    </FormCtx.Provider>
  );
}

export function FormMessage() {
  const { state, pending } = useFormResult();
  if (pending || !state.message) return null;
  return (
    <p
      role={state.ok ? "status" : "alert"}
      className={
        state.ok
          ? "mt-3 rounded-lg bg-brand-soft px-3 py-2 text-sm text-brand-dark"
          : "mt-3 rounded-lg border border-coral bg-[#fff1ef] px-3 py-2 text-sm text-brand-dark"
      }
    >
      {state.message}
    </p>
  );
}

export function SubmitButton({ children, pendingText, className }: { children: React.ReactNode; pendingText?: string; className?: string }) {
  const { pending } = useFormResult();
  return (
    <button type="submit" disabled={pending} className={className ?? buttonPrimary}>
      {pending ? (pendingText ?? "Saving…") : children}
    </button>
  );
}

function FieldError({ name, id }: { name: string; id?: string }) {
  const { state } = useFormResult();
  const msg = state.fieldErrors?.[name];
  if (!msg) return null;
  return (
    <p id={id ? `${id}-error` : undefined} className="mt-1 text-sm font-medium text-brand-dark">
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
        className={inputClass}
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
      <select
        id={id}
        name={name}
        aria-invalid={Boolean(state.fieldErrors?.[name])}
        className={inputClass}
        {...rest}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {help ? <p className={helpClass}>{help}</p> : null}
      <FieldError name={name} />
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
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-line px-3 text-sm text-ink has-[:checked]:border-brand has-[:checked]:bg-brand-soft"
          >
            <input
              type="checkbox"
              name={name}
              value={o.value}
              defaultChecked={defaultValues.includes(o.value)}
              className="h-4 w-4 accent-[#512b81]"
            />
            {o.label}
          </label>
        ))}
      </div>
      {help ? <p className={helpClass}>{help}</p> : null}
      <FieldError name={name} />
    </fieldset>
  );
}
