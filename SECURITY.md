# Security checklist

Checked on staging on 19 Nov 2026 (step 10). Re-run before go-live and after big changes.
How to re-run the database checks: `supabase/tests/rls_check.sql` in the SQL editor (it rolls itself back).

## Data access
| Check | Status |
|---|---|
| Row Level Security on every table, every table has explicit policies | ✅ 0 tables without RLS or policies (`public`, `private`) |
| Anonymous visitors cannot read any table | ✅ 0 grants to `anon`; RLS test confirms "permission denied" |
| Table privileges granted explicitly (newer projects have none by default) | ✅ migration 1200; same on staging and production |
| Full RLS test on production | ✅ passed 19 Nov 2026 |
| Employees see only their own rows; location and audit log are admin-only | ✅ RLS test |
| No one approves their own leave/correction or marks their own day absent | ✅ DB triggers + RLS test |
| Attendance and audit log cannot be deleted (except the 1-year leaver purge) | ✅ DB triggers + RLS test |
| Server-only functions (jobs, login, provisioning) not callable by users | ✅ execute revoked; RLS test |
| User ID always from the session, never from the request body | ✅ all actions use `requireUser/requireAdmin` + `auth.uid()` |
| Every server action / route checks identity and role first | ✅ (`requireUser`, `requireAdmin`, cron secret) |
| Every input validated on the server with Zod | ✅ |
| Check-in location/time decided by the server (database function, server clock) | ✅ |
| Supabase security advisor | ✅ only expected notes: user-callable functions that check identity themselves; leaked-password protection (needs Pro, see below) |

## Secrets
| Check | Status |
|---|---|
| `.env*` ignored by git (only `.env.example` tracked) | ✅ |
| No keys in tracked files or git history (JWT / Resend key patterns) | ✅ none found |
| Service role key only in server code (`server-only` import) | ✅ |
| Daily job protected by `CRON_SECRET` (constant-time compare) | ✅ 401 without/with wrong secret |

## Login
| Check | Status |
|---|---|
| Public sign-up disabled in Supabase Auth | ✅ staging · ✅ production |
| Password rules: 8+ chars, letters and digits (app + Supabase) | ✅ staging · ✅ production |
| Lockout after 5 failures, same message for wrong code/password | ✅ |
| Setup links: random 256-bit, stored as SHA-256 hash, single use, 48 h | ✅ |
| Leaked-password protection (HaveIBeenPwned) | ⬜ turn on with Supabase Pro |

## Web
| Check | Status |
|---|---|
| HTTPS only (HSTS), no framing, nosniff, strict referrer | ✅ headers in `next.config.ts` |
| Content-Security-Policy (self + Supabase + Sentry) | ✅ no violations on employee/admin pages |
| Geolocation allowed for this site only; camera/microphone off | ✅ Permissions-Policy |
| Error reports (Sentry) carry no IPs, cookies, headers, bodies, query strings, tokens | ✅ `src/lib/sentry-options.ts` |

## Dependencies
| Check | Status |
|---|---|
| `npm audit --omit=dev` | ⚠️ 5 moderate, all in `@sentry/bundler-plugins` → `glob`/`minimatch` (build-time only, no user input). Fix needs a major Sentry upgrade; accepted for now, re-check monthly. |

## Backups and recovery
| Check | Status |
|---|---|
| Production on Supabase Pro (daily backups, 7 days) | ⬜ at go-live |
| Restore tested once (Supabase dashboard > Database > Backups) | ⬜ after first backup exists |
