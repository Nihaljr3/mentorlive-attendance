import Image from "next/image";
import type { CurrentUser } from "@/lib/auth/session";

export function AppHeader({ user }: { user: CurrentUser }) {
  const roleLabel = user.roleKey === "backup_admin" ? "Backup admin" : user.isAdmin ? "Admin" : "Employee";

  return (
    <header className="bg-brand">
      <div className="mx-auto flex h-16 max-w-5xl items-center gap-3 px-4">
        <Image src="/brand/mentor-live-symbol.png" alt="MENTORLIVE" width={32} height={32} className="rounded-md" />
        <div className="min-w-0 leading-tight">
          <p className="truncate text-sm font-semibold text-white">{user.fullName}</p>
          <p className="text-xs text-white/85">
            {user.employeeCode} · {roleLabel}
          </p>
        </div>
        <form action="/logout" method="post" className="ml-auto">
          <button
            type="submit"
            className="inline-flex h-9 items-center rounded-lg bg-coral px-3 text-sm font-semibold text-brand-dark transition hover:brightness-95"
          >
            Log out
          </button>
        </form>
      </div>
    </header>
  );
}
