# Go-live checklist

Production = Supabase project **"Mentorlive"** (`rybufbrqnbkfwiqvgigs`) + Vercel + `attendance.mentorlive.in`.
Staging stays as it is for testing.

Items marked **(you)** need your accounts; **(Claude)** I can do once you approve.

## 1. Accounts (you)
- [ ] **Supabase Pro** on the production project (daily backups). Then turn on *Authentication > Providers > Email > Leaked password protection*.
- [ ] **Resend**: add domain `mentorlive.in`, add the DNS records it shows, wait for "Verified", create an API key.
- [ ] **Sentry**: create a project (platform: Next.js), copy the DSN.

## 2. Production database ✅ done 19 Nov 2026
- [x] Old app removed: 8 old tables, 8 old functions, 6 old edge functions, 2 old logins, old migration history.
- [x] All 12 migrations applied (`supabase db push --remote=rybufbrqnbkfwiqvgigs`).
- [x] Explicit table privileges (production does not grant them by default; migration 1200).
- [x] Auth: sign-up off, passwords 8+ with letters and digits, site URL `https://attendance.mentorlive.in`, old `localhost:5173` redirect removed. (Production keeps its own OTP length and secure-password-change settings.)
- [x] `supabase/tests/rls_check.sql` on production → "ALL RLS CHECKS PASSED" (rolled back, nothing left behind).
- [ ] After the first admin logs in: check *Settings* (office pin, radius, times), add this year's holidays and the departments.

## 3. Vercel (you, with the steps below)
The Vercel project `mentor-3eac/mentorlive-attendance` already exists and deploys `main`. It was first made for the old Vite app, so `vercel.json` forces the Next.js settings (fixed 19 Nov 2026; build now succeeds). Until step 2 below is done the live URL answers "500" because the app has no settings.
1. (done) Project connected to GitHub `Nihaljr3/mentorlive-attendance`, branch `main`.
2. Environment variables (Production). Easiest: open the gitignored file `.env.vercel.production` in this folder and paste all of it into the first field of Settings > Environment Variables, then Save and Redeploy. The table shows what each one is:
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

- [x] Done 19 Nov 2026: `SUPABASE_SERVICE_ROLE_KEY` and `CRON_SECRET` saved as Secret; all production variables are Production-only (not Preview); `NEXT_PUBLIC_APP_URL` = the vercel.app address until the domain is connected. Because both secrets were readable before, rotate them when convenient (new service key in Supabase > Project Settings > API; new random CRON_SECRET).

## 4. First admins (Claude, on the day the site is live)
Names and emails are agreed (HR admin = MLA-0001, backup founder admin = MLA-0002); they are kept out of this file.
Create them only once `attendance.mentorlive.in` works, because the setup links expire after 48 hours.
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
