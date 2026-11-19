# Database (Supabase)

`migrations/` holds the schema, in order. `tests/rls_check.sql` checks the security rules.

## Apply to STAGING (never production first)

Option A, dashboard (no install needed): open the staging project > SQL Editor.
Paste and run each file in `migrations/` in filename order (0100, 0200, 0300, 0400).

Option B, Supabase CLI:

```
supabase login
supabase link --project-ref <staging-project-ref>
supabase db push
```

## Test the rules

SQL Editor > paste `tests/rls_check.sql` > Run.
It creates a test HR admin and two test employees, tries allowed and forbidden actions as each,
then **rolls everything back** (nothing is left behind).
Pass = last result reads `ALL RLS CHECKS PASSED`. Fail = an error starting with `FAIL:`.

## Tables at a glance

| Table | Employee | Admin |
|---|---|---|
| profiles, user_roles | own row | all (code and role locked) |
| settings, holidays, leave_types, departments | read | read and edit |
| leave_balances | own | read and edit |
| leave_requests, correction_requests | own; submit | all; approve/reject others' only |
| attendance_days, attendance_events | own; read only | all |
| attendance_event_locations | none | read |
| audit_log, login_lockouts | none | read |

Attendance rows are written only by the server (after the geofence check, step 5).
Nothing in attendance, requests or the audit log can be deleted.
