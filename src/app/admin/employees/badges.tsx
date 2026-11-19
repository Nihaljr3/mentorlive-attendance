import type { Person } from "@/lib/admin/queries";
import { formatDate } from "@/lib/dates";
import { StatusBadge } from "@/components/ui/status-badge";

// Account state of a person: active / leaving / left, plus lock and password-setup flags.
export function StatusBadges({ p }: { p: Person }) {
  return (
    <span className="flex flex-wrap gap-1.5">
      {p.status === "left" ? (
        <StatusBadge tone="neutral">Former</StatusBadge>
      ) : p.status === "leaving" ? (
        <StatusBadge tone="warning">Leaving {formatDate(p.exitDate)}</StatusBadge>
      ) : (
        <StatusBadge tone="success">Active</StatusBadge>
      )}
      {p.lockedUntil ? <StatusBadge tone="danger">Locked</StatusBadge> : null}
      {p.status !== "left" && p.setup === "pending" ? <StatusBadge tone="info">Setup link sent</StatusBadge> : null}
      {p.status !== "left" && (p.setup === "expired" || p.setup === "none") ? <StatusBadge tone="warning">No password yet</StatusBadge> : null}
    </span>
  );
}
