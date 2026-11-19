import Image from "next/image";

// Placeholder home page for step 1. Replaced by the login screen in step 3.
export default function Home() {
  const env = process.env.APP_ENV === "production" ? "Production" : "Staging";

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="bg-brand">
        <div className="mx-auto flex h-16 max-w-5xl items-center gap-3 px-4">
          <Image
            src="/brand/mentor-live-symbol.png"
            alt="MENTORLIVE"
            width={36}
            height={36}
            className="rounded-md"
            priority
          />
          <span className="text-lg font-semibold text-white">MENTORLIVE Attendance</span>
          <span className="ml-auto rounded-full bg-coral px-3 py-1 text-xs font-semibold text-brand-dark">
            {env}
          </span>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-4 py-12">
        <h1 className="text-3xl font-bold tracking-tight text-brand sm:text-4xl">
          Setup is working.
        </h1>
        <p className="mt-3 max-w-prose text-ink-muted">
          This is the new MENTORLIVE attendance app. Login, check-in and leave
          will be added in the next steps.
        </p>

        <div className="mt-8 flex flex-wrap gap-3">
          <a
            href="/api/health"
            className="inline-flex h-11 items-center rounded-lg bg-brand px-5 text-sm font-semibold text-white transition hover:bg-brand-hover"
          >
            Check connection
          </a>
        </div>
      </main>

      <footer className="border-t border-line py-4 text-center text-xs text-ink-muted">
        MENTORLIVE · Mampad, Kerala
      </footer>
    </div>
  );
}
