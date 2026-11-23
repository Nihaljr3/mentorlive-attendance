// Shared class names. One definition per element so every page looks the same.
// Controls are 44px high on phones (touch) and 40px from the sm breakpoint.

export const inputClass =
  "block h-11 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink placeholder:text-ink-muted/70 transition focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 disabled:bg-canvas disabled:text-ink-muted aria-[invalid=true]:border-danger sm:h-10";

export const textareaClass =
  "block w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-muted/70 transition focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 aria-[invalid=true]:border-danger";

export const labelClass = "block text-sm font-medium text-ink";
export const helpClass = "mt-1 text-xs text-ink-muted";
export const errorClass = "mt-1 text-xs font-medium text-brand-dark";

const btn =
  "inline-flex h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 sm:h-10";

export const buttonPrimary = `${btn} bg-brand text-white hover:bg-brand-hover`;
export const buttonSecondary = `${btn} border border-line bg-surface text-ink hover:bg-brand-soft hover:text-brand`;
export const buttonDanger = `${btn} bg-danger text-brand-dark hover:brightness-95`;
export const buttonGhost = `${btn} text-brand hover:bg-brand-soft`;
export const buttonSmall =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-xs font-semibold text-ink transition hover:bg-brand-soft hover:text-brand disabled:cursor-not-allowed disabled:opacity-60";

export const cardClass = "rounded-xl border border-line bg-surface shadow-[var(--shadow-card)]";

// Legacy names still used by a few components; they map to the same status badge look.
export const badgeCoral = "inline-flex items-center rounded-full bg-danger-soft px-2.5 py-0.5 text-xs font-medium text-brand-dark";
export const badgeSoft = "inline-flex items-center rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-medium text-brand-dark";
export const badgeMuted = "inline-flex items-center rounded-full border border-line bg-canvas px-2.5 py-0.5 text-xs font-medium text-ink-muted";
