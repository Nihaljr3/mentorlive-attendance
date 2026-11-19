import { IconAlert, IconSearch } from "@/components/icons";
import { buttonSecondary } from "./styles";

/** Nothing to show (no data, or filters match nothing). */
export function EmptyState({
  title,
  description,
  icon,
  action,
}: {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-brand-soft text-brand">
        {icon ?? <IconSearch />}
      </span>
      <p className="text-sm font-semibold text-ink">{title}</p>
      {description ? <p className="mt-1 max-w-sm text-sm text-ink-muted">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

/** Something went wrong. Used by the error boundaries of each area. */
export function ErrorState({
  title = "Something went wrong",
  description = "This page could not be loaded. Please try again.",
  onRetry,
}: {
  title?: string;
  description?: string;
  onRetry?: () => void;
}) {
  return (
    <div role="alert" className="mx-auto flex max-w-md flex-col items-center px-6 py-16 text-center">
      <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-danger-soft text-[#a63a31]">
        <IconAlert />
      </span>
      <p className="text-base font-semibold text-ink">{title}</p>
      <p className="mt-1 text-sm text-ink-muted">{description}</p>
      {onRetry ? (
        <button type="button" onClick={onRetry} className={`${buttonSecondary} mt-4`}>
          Try again
        </button>
      ) : null}
    </div>
  );
}

/** Grey placeholder block for loading states. */
export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-md bg-[#eceaf1] ${className}`} aria-hidden />;
}

/** Whole-page loading placeholder: header, a row of stat cards and a table-shaped block. */
export function PageSkeleton() {
  return (
    <div role="status" aria-live="polite" aria-label="Loading">
      <Skeleton className="mb-2 h-7 w-48" />
      <Skeleton className="mb-6 h-4 w-72" />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-20" />
        ))}
      </div>
      <Skeleton className="h-72" />
      <span className="sr-only">Loading…</span>
    </div>
  );
}
