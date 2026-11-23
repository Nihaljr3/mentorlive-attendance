import Image from "next/image";

// Centered card used by the login and setup screens.
export function AuthShell({
  title,
  subtitle,
  children,
  variant = "employee",
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  variant?: "employee" | "admin";
}) {
  const admin = variant === "admin";
  return (
    <div className={`flex min-h-dvh flex-col ${admin ? "bg-brand-dark" : "bg-brand-soft"}`}>
      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-sm">
          <div className="mb-6 flex flex-col items-center text-center">
            <Image
              src="/brand/mentor-live-symbol.png"
              alt=""
              width={56}
              height={56}
              className="rounded-xl"
              priority
            />
            <p className={`mt-3 text-sm font-semibold tracking-wide ${admin ? "text-white" : "text-brand"}`}>MENTORLIVE Attendance</p>
            {admin ? (
              <span className="mt-2 inline-flex items-center rounded-full bg-coral px-3 py-0.5 text-xs font-semibold text-brand-dark">Admin area</span>
            ) : null}
          </div>
          <div className="rounded-xl border border-line bg-surface p-6 shadow-[var(--shadow-card)]">
            <h1 className="text-xl font-semibold text-ink">{title}</h1>
            {subtitle ? <p className="mt-1 text-sm text-ink-muted">{subtitle}</p> : null}
            <div className="mt-5">{children}</div>
          </div>
        </div>
      </main>
    </div>
  );
}

export function FormError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2.5 text-sm text-brand-dark">
      {message}
    </p>
  );
}

export const inputClass =
  "mt-1 block h-11 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink placeholder:text-ink-muted/70 transition focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 aria-[invalid=true]:border-danger";

export const primaryButtonClass =
  "inline-flex h-11 w-full items-center justify-center rounded-lg bg-brand px-5 text-sm font-semibold text-white transition hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60";
