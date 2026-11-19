import type { z } from "zod";

// Result every form server action returns.
export type ActionState = {
  ok?: boolean;
  message?: string;
  fieldErrors?: Record<string, string>;
  data?: Record<string, string>;
  /** Changes on every completed submit, so forms can react to repeat results. */
  at?: number;
};

export type FormAction = (prev: ActionState, formData: FormData) => Promise<ActionState>;

/** Turn a Zod error into one message per field (first message wins). */
export function zodFieldErrors(error: z.ZodError): ActionState {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!fieldErrors[key]) fieldErrors[key] = issue.message;
  }
  return { ok: false, message: "Please fix the highlighted fields.", fieldErrors, at: Date.now() };
}

export function ok(message: string, data?: Record<string, string>): ActionState {
  return { ok: true, message, data, at: Date.now() };
}

export function fail(message: string): ActionState {
  return { ok: false, message, at: Date.now() };
}

/** FormData -> plain object of strings (checkbox groups -> string[]). */
export function formToObject(formData: FormData, multi: string[] = []) {
  const out: Record<string, string | string[]> = {};
  for (const key of new Set(formData.keys())) {
    if (key.startsWith("$ACTION")) continue;
    out[key] = multi.includes(key) ? formData.getAll(key).map(String) : String(formData.get(key) ?? "");
  }
  for (const key of multi) if (!(key in out)) out[key] = [];
  return out;
}
