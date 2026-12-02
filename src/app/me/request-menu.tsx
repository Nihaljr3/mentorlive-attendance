"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { buttonPrimary } from "@/components/ui/styles";
import { IconBuilding, IconChevronDown, IconClock, IconLeave } from "@/components/icons";

const ITEMS = [
  { href: "/me/requests?tab=on-duty", label: "On duty", hint: "Client visit, meeting, work away from the office", icon: IconBuilding },
  { href: "/me/requests", label: "Leave", hint: "Time off, full or half day", icon: IconLeave },
  { href: "/me/requests?tab=correction", label: "Attendance correction", hint: "Missed or wrong check-in or check-out", icon: IconClock },
];

// "Request" button on My attendance: one place to start any request.
export function RequestMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button type="button" className={buttonPrimary} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        Request
        <IconChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open ? (
        <div role="menu" className="absolute right-0 z-30 mt-2 w-72 overflow-hidden rounded-xl border border-line bg-surface p-1 shadow-lg">
          {ITEMS.map(({ href, label, hint, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-start gap-3 rounded-lg px-3 py-2.5 hover:bg-brand-soft focus-visible:bg-brand-soft focus-visible:outline-none"
            >
              <Icon className="mt-0.5 h-5 w-5 shrink-0 text-brand" />
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-ink">{label}</span>
                <span className="block text-xs text-ink-muted">{hint}</span>
              </span>
            </Link>
          ))}
        </div>
      ) : null}
    </div>
  );
}
