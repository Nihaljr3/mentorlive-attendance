# MENTORLIVE Attendance App: Project Rules

Read this file before every task. If a task conflicts with it, stop and ask.

## What we are building
An employee attendance and leave web app for MENTORLIVE, a startup with 2 employees now, growing to 10-30. Two roles: admin (HR, plus a backup founder admin) and employee. Live at attendance.mentorlive.in.

## Stack (do not change without asking)
- Next.js (App Router) with TypeScript and Tailwind CSS
- Supabase: PostgreSQL, Auth, Row Level Security (RLS)
- Hosting: Vercel
- Email: Resend, sending from mentorlive.in
- Excel export: SheetJS (xlsx)
- Charts: Recharts
- Validation: Zod
- Errors: Sentry

## Brand
- Primary purple #512B81: primary buttons (white text), headers, links
- Coral #FF6B5E: accents, icons, status badges (dark purple text on coral, never white)
- White #FFFFFF: background
- Body text: near-black or dark purple. Contrast at least 4.5:1.
- Mobile-friendly. Installable as a PWA.

## Users and roles
- employee: sees only their own records.
- admin: sees all employees, approves requests, manages settings.
- backup admin: same as admin.
- Roles are stored in a roles table and user_roles table, not hardcoded.
- No one can approve their own leave or correction.

## Login
- Employees log in with employee code and password. The code maps to a Supabase Auth email internally. Never show the internal email to the user.
- Internal login email: <code in lowercase>@staff.mentorlive.in (e.g. mle-0001@staff.mentorlive.in). Never receives mail, never shown.
- New employees get a one-time setup link by email to set their own password. Link expiry: 48 hours (setting). The link works once; issuing a new link cancels older ones.
- Forgotten password: no self-service reset. HR (or, for an admin, the other admin) sends a new setup link.
- Admins can change their OWN password while logged in (Admin sidebar > Change password): current password required (wrong tries count towards the same lockout), all sessions end on any password change and this browser is signed straight back in. Employees use the HR-assisted reset only.
- Two sign-in pages: /login (employees, MLE codes) and /login/admin (admins, MLA codes). A code of the other kind gets the plain "invalid code or password" message, with no extra warning banners. Empty or badly formed fields show a small inline hint under the field. Codes are forgiving (MLA-2 = MLA-0002).
- Password rules: at least 8 characters, at least one letter and one number.
- Passwords are never stored or logged by the app.
- Lock out after 5 failed attempts in a row. The lock lifts after 30 minutes (setting); an admin can unlock sooner. Wrong code and wrong password show the same message.
- Login lasts 30 days from the last visit, or until the user logs out.
- (Speed decision) Pages verify the login token locally (getClaims) instead of asking Supabase Auth each time. Inactive users and leavers are still blocked at once by the profile check; a session ended elsewhere (password change, admin action) can keep working until its token expires (up to 1 hour).
- Public sign-up is disabled. Accounts are created only by an admin (or the setup script for the first admin).

## Managing employees (decided in step 4)
- Admins create employees from the app. Admin accounts (including the backup admin) are created only with the setup script.
- Required when adding: full name, contact email, department, join date. Optional: phone, designation.
- Until email is set up (step 8), the admin copies the setup link and sends it to the employee. From step 8 it is also emailed.
- No leave balances are created until the leave year and pro-rating rules are decided (step 7).
- Leavers: access works until the end of the last working day (IST); from the next day login is blocked and sessions stop working.
- Holidays can be deleted. Departments are only deactivated, never deleted.
- Both HR admin and backup admin can change settings. An admin cannot mark themselves as a leaver.
- Geofence radius allowed range: 10-500 m.

## Employee codes
- Generated automatically when an admin creates a user. Never reused.
- Admins (HR and backup founder admin): MLA-0001, MLA-0002, and so on.
- Employees: MLE-0001, MLE-0002, and so on.
- Admin and employee codes are separate sequences, always 4 digits.
- An employee can never be made an admin. A user's role is fixed when the account is created.

## Timezone
- All dates and times use IST (Asia/Kolkata).

## Office location
- Pin: latitude 11.2415435, longitude 76.1768512 (Mampad, Kerala)
- Geofence radius: 75 m to start (adjust after testing at the office). Store it in settings, not in code.
- Check-in and check-out are accepted only if the server confirms the coordinates are inside the radius. The browser result is never trusted.
- Reject readings with poor GPS accuracy (threshold in settings, to be confirmed).

## Working rules
- Check-in opens 9:30 AM.
- On time: check-in up to 9:40 AM. After 9:40 is late. The grace time is an admin setting.
- Lunch 1:00-2:00 PM is paid and counts toward work time.
- Required work: 7.5 hours per day, including lunch.
- Working days: Monday to Saturday. Sunday is the weekly off.
- Public holidays come from an admin-managed holidays table and are not working days.
- Absences are never marked automatically. A day with no check-in shows "Pending" until an admin confirms it as absent.
- A missing check-out leaves the day "Incomplete" until the employee submits a correction and the admin approves it.
- Working hours = first check-in to last check-out, minus unpaid time.

## Check-in and check-out (decided in step 5)
- More than one check-in/check-out pair per day is allowed. Time between a check-out and the next check-in is unpaid and is subtracted.
- Check-in before the opening time (9:30) is blocked. No latest check-in time; a late check-in is still recorded as late.
- Late = first check-in after the "on time until" minute (9:40 means 9:40:59 is still on time).
- Check-in on a Sunday (weekly off) or a public holiday is blocked.
- Early departure = at the last check-out, worked time (including paid lunch) is less than the required hours.
- GPS accuracy limit starts at 100 m (setting).
- Admins also check in, from "My attendance".
- Half-day leave check-in rules are built in step 7.
- Fake-GPS risk is accepted; admins can see each check-in's coordinates and accuracy.
- Times always come from the server clock, never the device.

## Admin dashboard (decided in step 6)
- Only past working days can be marked absent (never today), and only on or after the join date and up to the last working day.
- "Needs action" looks back 30 days.
- An admin can undo "absent" (day returns to Pending). Both are audited. No one marks their own day.
- Location: distance and accuracy shown; a "View on map" link opens Google Maps only when clicked.
- Today's view refreshes every 60 seconds. Admins appear in the lists, labelled "Admin".

## Lates and pay
- Every 3 late check-ins deduct half a day of pay.
- Lates do NOT touch the leave balance.
- (Step 9) Lates are counted per calendar month: 3-5 = 0.5 day, 6-8 = 1 day, and so on. Leftover lates do not carry over.
- (Step 9) Pending and Incomplete days are never deducted automatically; payroll lists them under "To resolve" so HR fixes them first.

## Reports (decided in step 9)
- Admins only. Location is never exported. Max range 1 year. Admins included, labelled, with a filter to hide them.
- Excel: one sheet per report (monthly also has a day grid), title row with report, period and filters, frozen headers, file names like MENTORLIVE_Payroll_2026-11.xlsx.

## Leave
- 18 days per year: sick 6, casual 6, personal 6. Each type has its own limit.
- Reason is required. Supporting document is optional (accepted types and size limit in settings).
- Half-day leave: applied in advance, must be approved. Deducts 0.5 days. An approved half-day allows a later check-in that is not counted as late. See "Leave details" below.
- Past-date leave requests are not allowed.
- Carry-over: up to 3 unused days move to the next year. The rest is forfeited. The number is a setting.
- If a leave type is used up, the employee may submit an unpaid leave request for admin decision. Do not block the request.

### Leave details (decided in step 7)
- Leave year: January to December.
- Mid-year joiners are pro-rated: each type gets 6 x (months left in the year, counting the join month) / 12, rounded to the nearest half day. Example: joining in July gives 3 / 3 / 3.
- Balances are created automatically for each person and year.
- Half-day: any leave type, 0.5 days, employee picks Morning or Afternoon. Morning half: check-in on time until the end of lunch (2:00 PM). Required hours on a half-day: half of the normal required time (3h 45m).
- A request cannot overlap another pending or approved request. A request cannot span two leave years.
- Leave for today is allowed only if the person has not checked in today. Past dates are blocked.
- A paid type cannot go below zero (pending requests count). Unpaid leave is offered when a type is used up and does not touch the balance.
- Employees can cancel their own request while it is pending. Approved leave cannot be reversed in step 7.
- Approved full-day leave marks those working days "On leave"; check-in on those days is blocked.
- Documents: PDF, JPG, PNG up to 5 MB (settings).
- Admins apply for leave the same way; the other admin decides.

### Corrections (decided in step 7)
- A correction adds a missing/wrong check-in and/or check-out time (marked as a correction, never replacing the device record), then the day is recalculated, including Late.
- One pending correction per date.

### On duty (proposed 2 Dec 2026, pending owner confirmation)
- Work away from the office (client visit, meeting, training, field work, other). Types are data (on_duty_types), not code.
- Employee: Attendance > Request > On duty. Units: Days (date range, working days counted by the database) or Hours (one working day, from and to time). Reason required.
- Approved by an admin like leave: no self-approval, owner can cancel while pending, escalates to the backup admin after the escalation window. Never touches the leave balance.
- Dates: future dates, or past dates within the correction window (2 working days, same setting as corrections).
- Cannot overlap another pending/approved on duty request or full-day leave; full on duty days cannot overlap any leave.
- Approved full days: day status "On duty", counts as worked (reports and payroll), never late or early. Check-in is optional on those days.
- Approved hours: count toward the required time (no double counting with checked-in time). If they cover the on-time cut-off, the cut-off moves to the end of the duty (no extra grace, same as a morning half-day).

## Approvals and escalation
- HR admin approves all leave and corrections.
- Backup founder admin approves if HR is unavailable.
- If a request is not actioned within 2 working days, escalate to the backup admin.
- Corrections (regularization) must be submitted within 2 working days of the date.

## Emails and daily jobs (decided in step 8)
- Emails go through Resend from attendance@mentorlive.in to each person's contact email: setup link, request submitted (to HR admin; to backup admin if HR is the requester), decision (to the employee), escalation (to backup admin, HR copied), missed check-out reminder.
- If email is not configured or fails, the action still succeeds; the attempt is logged in email_log.
- One daily job at about 7:00 PM IST (Vercel Hobby cron), protected by CRON_SECRET: escalations, missed check-out reminders, leaver deactivation (day after the last working day), 1-year purge, new-year balances with carry-over, orphan document cleanup.
- Carry-over: up to 3 unused days IN TOTAL (all paid types together) go into one pool and are added as extra casual days next year. The number is a setting.
- 1-year purge deletes the person's attendance, locations, leave, corrections, balances, documents, setup links, lockout, role, profile, login, and all audit entries about them. A person still referenced as an approver of someone else's request is kept and reported.

## Leavers
- Access ends on the last day (account deactivated, login blocked).
- Records are kept for 1 year after exit, then deleted by a scheduled job.

## Data and security rules
- Enable Row Level Security on every table. Every table needs explicit policies.
- Never put the Supabase service role key, database passwords, or API keys in code or in the browser. Use environment variables in .env.local, and make sure .env files are in .gitignore.
- Validate every input on the server with Zod.
- Take the user's ID from the session, never from the request body.
- Attendance records are never deleted. Changes are logged in audit_log with who, what, old value, new value, and time.
- Location data is stored only at check-in and check-out and is visible to admins only.
- Every API route must check identity and role before doing anything.

## Reports
- Reports: daily attendance, monthly attendance, late and early departures, leave report, payroll summary.
- Filters: department, employee, date range, status.
- Export to Excel (.xlsx).

## Build order (one step at a time; wait for approval before the next)
1. Project setup: Next.js, Supabase connection, GitHub repo, staging environment.
2. Database schema and RLS policies. Test with an employee account.
3. Authentication: login by code, one-time setup link, logout.
4. Admin: create employee with auto code, settings screen.
5. Attendance: check-in and check-out with geofence, timer, status logic.
6. Admin dashboard and today's status.
7. Leave and corrections with approval routing and escalation.
8. Notifications and scheduled jobs.
9. Reports and Excel export.
10. Monitoring, backups, security checklist, go-live.

## Working agreement
- Before writing code for a step, explain the plan in plain language and list any decisions needed.
- Do not decide any rule that is not written here. Ask first, and mark it TBD in code comments.
- After each step, tell me what to test and how.
- Keep a CHANGELOG.md with one line per completed step.
- Never commit secrets. Never run destructive database commands (drop, delete all) without asking.
