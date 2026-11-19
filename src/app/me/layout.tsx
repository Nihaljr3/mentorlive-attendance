import { AppHeader } from "@/components/app-header";
import { requireUser } from "@/lib/auth/session";
import { MeNav } from "./me-nav";

export default async function MeLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <div className="flex min-h-dvh flex-col bg-[#fbfaFd]">
      <AppHeader user={user} />
      <MeNav isAdmin={user.isAdmin} />
      <main className="mx-auto w-full max-w-2xl flex-1 space-y-6 px-4 py-6">{children}</main>
    </div>
  );
}
