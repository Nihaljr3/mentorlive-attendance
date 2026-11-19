import type { Person } from "@/lib/admin/queries";
import { formatDate } from "@/lib/dates";
import { badgeCoral, badgeMuted, badgeSoft } from "@/components/ui/styles";

export function StatusBadges({ p }: { p: Person }) {
  return (
    <span className="flex flex-wrap gap-1.5">
      {p.status === "left" ? (
        <span className={badgeMuted}>Left</span>
      ) : p.status === "leaving" ? (
        <span className={badgeCoral}>Leaving {formatDate(p.exitDate)}</span>
      ) : (
        <span className={badgeSoft}>Active</span>
      )}
      {p.lockedUntil ? <span className={badgeCoral}>Locked</span> : null}
      {p.status !== "left" && p.setup === "pending" ? <span className={badgeMuted}>Setup link sent</span> : null}
      {p.status !== "left" && (p.setup === "expired" || p.setup === "none") ? (
        <span className={badgeCoral}>No password yet</span>
      ) : null}
    </span>
  );
}
