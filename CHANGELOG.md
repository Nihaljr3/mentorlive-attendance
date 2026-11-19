# Changelog

One line per completed step.

- 2026-11-19 Step 1: Next.js + TypeScript + Tailwind project, Supabase clients (browser, server, admin), env validation with Zod, security headers, /api/health check, brand theme. Pending your test.
- 2026-11-19 Step 2: Database schema (roles, profiles with MLA/MLE codes, settings, holidays, leave, attendance, corrections, audit log, lockouts), RLS on every table, guards (no self-approval, no past-date leave, correction window, no deletes), private leave-documents bucket, RLS check script. Applied to staging (old legacy tables removed); RLS check and security advisor pass on staging. Pending your review.
