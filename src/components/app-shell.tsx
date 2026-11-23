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
  IconLeave,
  IconLock,
  IconLogout,
  IconMenu,
  IconReports,
  IconSettings,
  IconUsers,
} from "@/components/icons";
import { Avatar } from "@/components/ui/avatar";

type Item = { href: string; label: string; short?: string; icon: React.ReactNode; badge?: number };
type Group = { label?: string; items: Item[] };

export type ShellUser = { fullName: string; code: string; roleLabel: string };

// One application shell for the admin area and the employee area, so the product looks
// like a single system. Desktop: fixed sidebar. Phones: top bar + slide-over menu (admins)
// or a bottom tab bar (employees).
export function AppShell({
  variant,
  user,
  pending = 0,
  children,
}: {
  variant: "admin" | "employee";
  user: ShellUser;
  pending?: number;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  // Close the mobile menu when the page changes (state adjusted during render, no effect).
  const [menuPath, setMenuPath] = useState(pathname);
  if (menuPath !== pathname) {
    setMenuPath(pathname);
    setOpen(false);
  }
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const personal: Item[] = [
    { href: "/me", label: "My attendance", short: "Attendance", icon: <IconClock /> },
    { href: "/me/requests", label: "Leave & corrections", short: "Leave", icon: <IconLeave /> },
  ];
  const groups: Group[] =
    variant === "admin"
      ? [
          {
            label: "Workspace",
            items: [
              { href: "/admin", label: "Overview", icon: <IconDashboard /> },
              { href: "/admin/approvals", label: "Approvals", icon: <IconApprovals />, badge: pending },
              { href: "/admin/employees", label: "Employees", icon: <IconUsers /> },
              { href: "/admin/reports", label: "Reports", icon: <IconReports /> },
              { href: "/admin/settings", label: "Settings", icon: <IconSettings /> },
            ],
          },
          { label: "Personal", items: personal },
        ]
      : [{ items: personal }];

  const isActive = (href: string) => (href === "/admin" || href === "/me" ? pathname === href : pathname.startsWith(href));
  const current = groups.flatMap((g) => g.items).find((i) => isActive(i.href));

  const nav = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 shrink-0 items-center gap-3 border-b border-line px-5">
        <Image src="/brand/mentor-live-symbol.png" alt="" width={32} height={32} className="rounded-lg" />
        <div className="leading-tight">
          <p className="text-sm font-semibold text-ink">MENTORLIVE</p>
          <p className="text-xs text-ink-muted">{variant === "admin" ? "Admin" : "Attendance"}</p>
        </div>
      </div>

      <nav aria-label="Main" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {groups.map((g, gi) => (
          <div key={gi}>
            {g.label ? <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">{g.label}</p> : null}
            <ul className="space-y-0.5">
              {g.items.map((it) => {
                const active = isActive(it.href);
                return (
                  <li key={it.href}>
                    <Link
                      href={it.href}
                      aria-current={active ? "page" : undefined}
                      className={`relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                        active ? "bg-brand-soft text-brand" : "text-ink hover:bg-canvas"
                      }`}
                    >
                      {active ? <span className="absolute inset-y-1.5 left-0 w-1 rounded-r bg-coral" aria-hidden /> : null}
                      <span className={active ? "text-brand" : "text-ink-muted"}>{it.icon}</span>
                      <span className="flex-1">{it.label}</span>
                      {it.badge ? (
                        <span className="rounded-full bg-coral px-2 py-0.5 text-xs font-semibold text-brand-dark" aria-label={`${it.badge} waiting`}>
                          {it.badge}
                        </span>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="shrink-0 border-t border-line p-4">
        <div className="flex items-center gap-3">
          <Avatar name={user.fullName} />
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-ink">{user.fullName}</p>
            <p className="truncate text-xs text-ink-muted">
              {user.code} · {user.roleLabel}
            </p>
          </div>
        </div>
        <div className="mt-3 flex gap-2">
          {variant === "admin" ? (
            <Link
              href="/admin/account"
              aria-current={pathname === "/admin/account" ? "page" : undefined}
              className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-line text-xs font-semibold text-ink transition hover:bg-brand-soft hover:text-brand"
            >
              <IconLock className="h-4 w-4" /> Password
            </Link>
          ) : null}
          <form action="/logout" method="post" className="flex-1">
            <button
              type="submit"
              className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-line text-xs font-semibold text-ink transition hover:bg-brand-soft hover:text-brand"
            >
              <IconLogout className="h-4 w-4" /> Log out
            </button>
          </form>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh bg-canvas">
      {/* desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 border-r border-line bg-surface lg:block">{nav}</aside>

      {/* phone / tablet top bar */}
      <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-line bg-surface px-4 lg:hidden">
        {variant === "admin" ? (
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Open menu"
            aria-expanded={open}
            className="-ml-2 flex h-10 w-10 items-center justify-center rounded-lg text-ink hover:bg-canvas"
          >
            <IconMenu />
          </button>
        ) : null}
        <Image src="/brand/mentor-live-symbol.png" alt="" width={28} height={28} className="rounded-md" />
        <p className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">{current?.label ?? "MENTORLIVE"}</p>
        {variant === "admin" && pending ? (
          <Link href="/admin/approvals" className="rounded-full bg-coral px-2.5 py-1 text-xs font-semibold text-brand-dark">
            {pending} waiting
          </Link>
        ) : null}
        {variant === "employee" ? (
          <form action="/logout" method="post">
            <button type="submit" aria-label="Log out" className="flex h-10 w-10 items-center justify-center rounded-lg text-ink hover:bg-canvas">
              <IconLogout />
            </button>
          </form>
        ) : null}
      </header>

      {/* admin slide-over menu */}
      {variant === "admin" && open ? (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-ink/50" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-72 max-w-[85%] bg-surface shadow-xl">
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close menu"
              className="absolute right-3 top-3.5 z-10 flex h-9 w-9 items-center justify-center rounded-lg text-ink-muted hover:bg-canvas"
            >
              <IconClose />
            </button>
            {nav}
          </div>
        </div>
      ) : null}

      <main className={`lg:pl-60 ${variant === "employee" ? "pb-20 lg:pb-0" : ""}`}>
        <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</div>
      </main>

      {/* employee bottom tab bar (phones and tablets) */}
      {variant === "employee" ? (
        <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-2 border-t border-line bg-surface lg:hidden">
          {personal.map((it) => {
            const active = isActive(it.href);
            return (
              <Link
                key={it.href}
                href={it.href}
                aria-current={active ? "page" : undefined}
                className={`flex flex-col items-center gap-0.5 py-2.5 text-xs font-medium ${active ? "text-brand" : "text-ink-muted"}`}
              >
                <span className={`flex h-7 w-12 items-center justify-center rounded-full ${active ? "bg-brand-soft" : ""}`}>{it.icon}</span>
                {it.short ?? it.label}
              </Link>
            );
          })}
        </nav>
      ) : null}
    </div>
  );
}
