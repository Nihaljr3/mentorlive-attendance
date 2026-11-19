"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function MeNav({ isAdmin }: { isAdmin: boolean }) {
  const pathname = usePathname();
  const links = [
    { href: "/me", label: "My attendance" },
    { href: "/me/requests", label: "Leave & corrections" },
    ...(isAdmin ? [{ href: "/admin", label: "Admin area" }] : []),
  ];
  return (
    <nav aria-label="Employee" className="border-b border-line bg-white">
      <div className="mx-auto flex max-w-2xl gap-1 overflow-x-auto px-4">
        {links.map((l) => {
          const active = pathname === l.href;
          return (
            <Link
              key={l.href}
              href={l.href}
              aria-current={active ? "page" : undefined}
              className={`whitespace-nowrap border-b-2 px-3 py-3 text-sm font-semibold transition ${
                active ? "border-coral text-brand" : "border-transparent text-ink-muted hover:text-brand"
              }`}
            >
              {l.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
