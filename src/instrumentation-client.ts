import { sentryDsn, sentryOptions } from "@/lib/sentry-options";

// Browser error reporting (Sentry). Off unless NEXT_PUBLIC_SENTRY_DSN is set.
// No session replay, no tracing, no personal data.
// The Sentry SDK is large (about a third of the first download), so it is loaded
// in the background only when a DSN is set, and never blocks the first page.
if (sentryDsn) {
  void import("@sentry/nextjs").then((Sentry) => Sentry.init(sentryOptions));
}
