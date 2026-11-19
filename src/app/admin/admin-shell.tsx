"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  IconApprovals,
  IconClock,
  IconClose,
  IconDashboard,
  IconLogout,
  IconMenu,
  IconReports,
  IconSettings,
  IconUsers,
} from "@/components/icons";

type Item = { href: string; label: string; icon: React.ReactNode; badge?: number };

// Left sidebar on desktop; top bar + slide-over menu on phones.
export function AdminShell({
  user,
  pending,
  children,
}: {
  user: { fullName: string; code: string; roleLabel: string };
  pending: number;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const items: Item[] = [
    { href: "/admin", label: "Overview", icon: <IconDashboard /> },
    { href: "/admin/approvals", label: "Approvals", icon: <IconApprovals />, badge: pending },
    { href: "/admin/employees", label: "Employees", icon: <IconUsers /> },
    { href: "/admin/reports", label: "Reports", icon: <IconReports /> },
    { href: "/admin/settings", label: "Settings", icon: <IconSettings /> },
    { href: "/me", label: "My attendance", icon: <IconClock /> },
  ];
  const isActive = (href: string) => (href === "/admin" ? pathname === "/admin" : pathname.startsWith(href));

  const nav = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 px-5 py-5">
        <Image src="/brand/mentor-live-symbol.png" alt="" width={36} height={36} className="rounded-lg" />
        <div className="leading-tight">
          <p className="text-sm font-bold text-white">MENTORLIVE</p>
          <p className="text-xs text-white/80">Attendance · Admin</p>
        </div>
      </div>

      <nav aria-label="Admin" className="flex-1 space-y-1 overflow-y-auto px-3 py-2">
        {items.map((it) => {
          const active = isActive(it.href);
          return (
            <Link
              key={it.href}
              href={it.href}
              aria-current={active ? "page" : undefined}
              className={`relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                active ? "bg-white/15 text-white" : "text-white/85 hover:bg-white/10 hover:text-white"
              }`}
            >
              {active ? <span className="absolute inset-y-2 left-0 w-1 rounded-r bg-coral" aria-hidden /> : null}
              <span className={active ? "text-coral" : "text-white/80"}>{it.icon}</span>
              <span className="flex-1">{it.label}</span>
              {it.badge ? (
                <span className="rounded-full bg-coral px-2 py-0.5 text-xs font-bold text-brand-dark" aria-label={`${it.badge} waiting`}>
                  {it.badge}
                </span>
              ) : null}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-white/15 p-4">
        <p className="truncate text-sm font-semibold text-white">{user.fullName}</p>
        <p className="text-xs text-white/80">
          {user.code} · {user.roleLabel}
        </p>
        <Link
          href="/admin/account"
          aria-current={pathname === "/admin/account" ? "page" : undefined}
          className="mb-3 mt-1 inline-block text-xs font-semibold text-white underline underline-offset-2 hover:text-coral"
        >
          Change password
        </Link>
        <form action="/logout" method="post">
          <button
            type="submit"
            className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-coral text-sm font-semibold text-brand-dark transition hover:brightness-95"
          >
            <IconLogout /> Log out
          </button>
        </form>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh bg-[#f7f4fb]">
      {/* desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 bg-brand md:block">{nav}</aside>

      {/* phone top bar */}
      <header className="sticky top-0 z-20 flex h-14 items-center gap-3 bg-brand px-4 md:hidden">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open menu"
          aria-expanded={open}
          className="flex h-10 w-10 items-center justify-center rounded-lg text-white hover:bg-white/10"
        >
          <IconMenu />
        </button>
        <Image src="/brand/mentor-live-symbol.png" alt="" width={28} height={28} className="rounded-md" />
        <p className="text-sm font-bold text-white">MENTORLIVE Admin</p>
        {pending ? (
          <Link href="/admin/approvals" className="ml-auto rounded-full bg-coral px-2.5 py-1 text-xs font-bold text-brand-dark">
            {pending} waiting
          </Link>
        ) : null}
      </header>

      {/* phone slide-over */}
      {open ? (
        <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-72 max-w-[85%] bg-brand shadow-xl">
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close menu"
              className="absolute right-3 top-4 flex h-9 w-9 items-center justify-center rounded-lg text-white hover:bg-white/10"
            >
              <IconClose />
            </button>
            {nav}
          </div>
        </div>
      ) : null}

      <main className="md:pl-64">
        <div className="mx-auto w-full max-w-6xl px-4 py-6 md:px-8 md:py-8">{children}</div>
      </main>
    </div>
  );
}
