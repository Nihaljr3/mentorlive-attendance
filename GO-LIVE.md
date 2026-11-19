# Go-live checklist

Production = Supabase project **"Mentorlive"** (`rybufbrqnbkfwiqvgigs`) + Vercel + `attendance.mentorlive.in`.
Staging stays as it is for testing.

Items marked **(you)** need your accounts; **(Claude)** I can do once you approve.

## 1. Accounts (you)
- [ ] **Supabase Pro** on the production project (daily backups). Then turn on *Authentication > Providers > Email > Leaked password protection*.
- [ ] **Resend**: add domain `mentorlive.in`, add the DNS records it shows, wait for "Verified", create an API key.
- [ ] **Sentry**: create a project (platform: Next.js), copy the DSN.

## 2. Production database (Claude, after your OK)
The production project still has the old app: 8 old tables (2 profiles, 1 office settings row, the rest empty), 2 old login accounts, and 3 old migration entries.
- [ ] Remove the old tables, functions and the 2 old logins (same as done on staging).
- [ ] Apply all migrations: `supabase db push --remote=rybufbrqnbkfwiqvgigs`.
- [ ] Auth settings: sign-up off, password min 8 with letters+digits (`supabase config push` against production).
- [ ] Run `supabase/tests/rls_check.sql` on production (rolls back) → "ALL RLS CHECKS PASSED".
- [ ] Check *Settings*: office pin, radius, times, holidays for the year, departments.

## 3. Vercel (you, with the steps below)
1. Import the GitHub repo `Nihaljr3/mentorlive-attendance`, branch `main`, framework Next.js.
2. Environment variables (Production):
   | Name | Value |
   |---|---|
   | `APP_ENV` | `production` |
   | `NEXT_PUBLIC_APP_URL` | `https://attendance.mentorlive.in` |
   | `NEXT_PUBLIC_SUPABASE_URL` | production project URL |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | production anon key |
   | `SUPABASE_SERVICE_ROLE_KEY` | production service role key (secret) |
   | `RESEND_API_KEY` | from Resend (secret) |
   | `EMAIL_FROM` | `attendance@mentorlive.in` |
   | `CRON_SECRET` | 32+ random characters (secret) |
   | `NEXT_PUBLIC_SENTRY_DSN` | from Sentry |
3. Deploy. The daily job (`vercel.json`) is picked up automatically.
4. Domain: *Project > Settings > Domains > Add* `attendance.mentorlive.in`. Vercel shows a **CNAME** record (`attendance` → `cname.vercel-dns.com`). Add it where mentorlive.in's DNS is managed. Wait for "Valid configuration".
5. In Supabase (production) *Authentication > URL configuration*: Site URL `https://attendance.mentorlive.in`.

## 4. First admins (Claude, with names and emails from you)
```
npm run create-user -- --role admin --name "HR NAME" --email hr@... --production
npm run create-user -- --role backup_admin --name "FOUNDER NAME" --email founder@... --production
```
(run with production values in the environment). Each prints a one-time setup link; they set passwords, then add employees from the app.

## 5. Smoke test on the live site
- [ ] HR logs in with MLA-0001; Approvals, Employees, Reports, Settings open.
- [ ] Add one employee → setup email arrives → password set → login with MLE-0001.
- [ ] At the office, on a phone: Check in / Check out works; distance shown is sensible. Adjust radius / GPS accuracy in Settings if needed.
- [ ] Leave request → email to HR → approve → email to employee.
- [ ] "Add to home screen" on a phone shows the MENTORLIVE icon.
- [ ] Vercel > Cron Jobs: run the daily job once by hand; response `"ok": true`.
- [ ] Sentry: no errors after the smoke test.

## 6. After go-live
- [ ] First Supabase backup appears (next day); note how to restore.
- [ ] Re-check `SECURITY.md` monthly (npm audit, advisor).
