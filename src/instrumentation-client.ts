import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "@/lib/sentry-options";

// Browser error reporting (Sentry). Off unless NEXT_PUBLIC_SENTRY_DSN is set.
// No session replay, no tracing, no personal data.
Sentry.init(sentryOptions);
