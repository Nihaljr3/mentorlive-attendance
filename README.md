# MENTORLIVE Attendance

Employee attendance and leave app for MENTORLIVE.
Rules for building it are in `CLAUDE.md`. Progress is in `CHANGELOG.md`.

Stack: Next.js (App Router) · TypeScript · Tailwind · Supabase · Vercel · Resend · Zod · Sentry · SheetJS · Recharts

## Run it on your computer

Needs Node.js 20.9 or newer (`node -v` to check).

1. Open a terminal in this folder:
   ```
   cd C:\Users\vpmni\Desktop\Mentorlive
   ```
2. Install packages:
   ```
   npm install
   ```
3. Create your settings file:
   ```
   copy .env.example .env.local
   ```
   Open `.env.local` and fill in your **staging** Supabase project's URL, anon key and service role key
   (Supabase dashboard > Project Settings > API). Do not use production keys.
4. Start the app:
   ```
   npm run dev
   ```
5. Open http://localhost:3000

## Create a user (first admin, or test users)

Until step 4 adds this to the admin screen, create users with the script.
It prints the employee code and a one-time setup link (48 hours, works once):

```
npm run create-user -- --role admin --name "Full Name" --email person@example.com
```

Roles: `admin`, `backup_admin`, `employee`. `--email` is optional (used for emails from step 4).
It refuses to run when `APP_ENV=production` unless you add `--production`.

## Folder layout

```
src/app/            pages and API routes
src/app/api/health  connection check
src/lib/env.ts      public settings (checked with Zod)
src/lib/env.server.ts  secret settings, server only
src/lib/supabase/   client.ts (browser), server.ts (logged-in user), admin.ts (service role, server only)
public/brand/       official logos
```

## Safety rules (short version)

- `.env.local` holds secrets and is never committed.
- The service role key is only used in `src/lib/supabase/admin.ts`, which cannot be imported by browser code.
- Every table has Row Level Security. See `CLAUDE.md` for the full list.

## Emails and the daily job (step 8)

- Emails are sent with Resend. Set `RESEND_API_KEY` and `EMAIL_FROM` (an address on a domain verified in Resend).
  Without them the app still works: emails are skipped and logged in the `email_log` table.
- The daily job is `/api/cron/daily`, scheduled in `vercel.json` (13:30 UTC = 7:00 PM IST).
  It needs `CRON_SECRET` (at least 32 random characters) in the Vercel project's environment variables;
  Vercel sends it automatically. To run it by hand:
  ```
  curl -H "Authorization: Bearer <CRON_SECRET>" https://<your-site>/api/cron/daily
  ```
