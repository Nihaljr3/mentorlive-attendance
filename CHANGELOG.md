# Changelog

One line per completed step.

- 2026-11-19 Step 1: Next.js + TypeScript + Tailwind project, Supabase clients (browser, server, admin), env validation with Zod, security headers, /api/health check, brand theme. Pending your test.
- 2026-11-19 Step 2: Database schema (roles, profiles with MLA/MLE codes, settings, holidays, leave, attendance, corrections, audit log, lockouts), RLS on every table, guards (no self-approval, no past-date leave, correction window, no deletes), private leave-documents bucket, RLS check script. Applied to staging (old legacy tables removed); RLS check and security advisor pass on staging. Pending your review.
- 2026-11-19 Step 3: Login by employee code (hidden internal email), 5-try lockout with 30-minute unlock, one-time 48-hour setup links (hashed, single use), logout, page protection with 30-day sessions, public sign-up disabled on staging, create-user script for the first admin and test users. Tested end-to-end on staging; pending your test.
- 2026-11-19 Step 4: Admin area (overview, employees, settings). Add employee with auto MLE code and copyable 48-hour setup link, edit details, last working day (leavers), new setup link, unlock. Settings for office/geofence (10-500 m), working times, leave and approvals, login rules, holidays, departments (deactivate only). Audit log records the acting admin. Tested on staging; pending your test.
