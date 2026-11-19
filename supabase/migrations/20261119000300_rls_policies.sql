-- =====================================================================
-- MENTORLIVE Attendance · Step 2 · Part 3: Row Level Security and grants
--
-- Who can do what (signed-in users only; anonymous visitors get nothing):
--   employee : reads only their own rows; can submit leave and correction
--              requests for themselves; cannot write attendance directly
--              (check-in/out goes through the server, which checks the geofence).
--   admin    : reads everything; manages settings, holidays, leave types,
--              balances, departments; decides other people's requests.
--   server   : the service role bypasses RLS. Used only in API routes after
--              checking identity and role (creating users, check-in/out, jobs).
-- Location data (attendance_event_locations) and audit_log: admins only.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Grants: anonymous visitors get nothing. Signed-in users get only what
-- RLS allows. TRUNCATE etc. are removed because RLS does not cover them.
-- ---------------------------------------------------------------------
revoke all on all tables    in schema public  from anon;
revoke all on all sequences in schema public  from anon;
revoke all on all functions in schema public  from anon;
revoke truncate, references, trigger on all tables in schema public from authenticated;

revoke all     on all tables    in schema private from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon;
grant  execute on all functions in schema private to authenticated, service_role;
grant  all     on all tables    in schema private to service_role;

-- Settings: remember which admin changed them last.
create or replace function private.settings_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.id is distinct from old.id then
    raise exception 'Settings row id cannot change' using errcode = '42501';
  end if;
  new.updated_by := (select auth.uid());
  return new;
end;
$$;
revoke execute on function private.settings_before_update() from public, anon;
create trigger settings_before_update before update on public.settings
  for each row execute function private.settings_before_update();

-- ---------------------------------------------------------------------
-- Enable RLS on every table
-- ---------------------------------------------------------------------
alter table public.roles                      enable row level security;
alter table public.user_roles                 enable row level security;
alter table public.departments                enable row level security;
alter table public.profiles                   enable row level security;
alter table public.settings                   enable row level security;
alter table public.holidays                   enable row level security;
alter table public.leave_types                enable row level security;
alter table public.leave_balances             enable row level security;
alter table public.leave_requests             enable row level security;
alter table public.correction_requests        enable row level security;
alter table public.attendance_days            enable row level security;
alter table public.attendance_events          enable row level security;
alter table public.attendance_event_locations enable row level security;
alter table public.login_lockouts             enable row level security;
alter table public.audit_log                  enable row level security;
alter table private.code_counters             enable row level security;

-- ---------------------------------------------------------------------
-- Policies
-- (select auth.uid()) / (select private.is_admin()) are wrapped so Postgres
-- evaluates them once per query instead of once per row.
-- ---------------------------------------------------------------------

-- roles: everyone signed in can read the role list. No writes.
create policy "roles: signed-in can read"
  on public.roles for select to authenticated
  using (true);

-- user_roles: own row or admin. Writes only by the server.
create policy "user_roles: read own or admin"
  on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));

-- departments: everyone signed in can read; admins add/edit. No delete (deactivate instead).
create policy "departments: signed-in can read"
  on public.departments for select to authenticated
  using (true);
create policy "departments: admin insert"
  on public.departments for insert to authenticated
  with check ((select private.is_admin()));
create policy "departments: admin update"
  on public.departments for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- profiles: own row or admin. Admin may edit (code and type are locked by trigger).
-- New profiles are created only by the server (it must create the login too).
create policy "profiles: read own or admin"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()));
create policy "profiles: admin update"
  on public.profiles for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- settings: everyone signed in can read (needed for check-in times); admins edit.
create policy "settings: signed-in can read"
  on public.settings for select to authenticated
  using (true);
create policy "settings: admin update"
  on public.settings for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- holidays: everyone signed in can read; admins manage.
create policy "holidays: signed-in can read"
  on public.holidays for select to authenticated
  using (true);
create policy "holidays: admin insert"
  on public.holidays for insert to authenticated
  with check ((select private.is_admin()));
create policy "holidays: admin update"
  on public.holidays for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));
create policy "holidays: admin delete"
  on public.holidays for delete to authenticated
  using ((select private.is_admin()));

-- leave_types: everyone signed in can read; admins edit.
create policy "leave_types: signed-in can read"
  on public.leave_types for select to authenticated
  using (true);
create policy "leave_types: admin insert"
  on public.leave_types for insert to authenticated
  with check ((select private.is_admin()));
create policy "leave_types: admin update"
  on public.leave_types for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- leave_balances: own or admin; admins set balances.
create policy "leave_balances: read own or admin"
  on public.leave_balances for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy "leave_balances: admin insert"
  on public.leave_balances for insert to authenticated
  with check ((select private.is_admin()));
create policy "leave_balances: admin update"
  on public.leave_balances for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- leave_requests: employees submit their own; admins decide other people's.
create policy "leave_requests: read own or admin"
  on public.leave_requests for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy "leave_requests: submit own"
  on public.leave_requests for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "leave_requests: admin decides others"
  on public.leave_requests for update to authenticated
  using ((select private.is_admin()) and user_id <> (select auth.uid()))
  with check ((select private.is_admin()) and user_id <> (select auth.uid()));

-- correction_requests: same pattern as leave.
create policy "correction_requests: read own or admin"
  on public.correction_requests for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy "correction_requests: submit own"
  on public.correction_requests for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "correction_requests: admin decides others"
  on public.correction_requests for update to authenticated
  using ((select private.is_admin()) and user_id <> (select auth.uid()))
  with check ((select private.is_admin()) and user_id <> (select auth.uid()));

-- attendance_days: own or admin. Employees never write directly.
-- Admins may add/update other people's days (e.g. confirm an absence). No deletes.
create policy "attendance_days: read own or admin"
  on public.attendance_days for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy "attendance_days: admin insert others"
  on public.attendance_days for insert to authenticated
  with check ((select private.is_admin()) and user_id <> (select auth.uid()));
create policy "attendance_days: admin update others"
  on public.attendance_days for update to authenticated
  using ((select private.is_admin()) and user_id <> (select auth.uid()))
  with check ((select private.is_admin()) and user_id <> (select auth.uid()));

-- attendance_events: own or admin, read only. Written by the server after the geofence check.
create policy "attendance_events: read own or admin"
  on public.attendance_events for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));

-- attendance_event_locations: admins only, read only.
create policy "attendance_event_locations: admin read"
  on public.attendance_event_locations for select to authenticated
  using ((select private.is_admin()));

-- login_lockouts: admins can see and unlock. Written by the server on login.
create policy "login_lockouts: admin read"
  on public.login_lockouts for select to authenticated
  using ((select private.is_admin()));
create policy "login_lockouts: admin update"
  on public.login_lockouts for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- audit_log: admins read. Rows are written only by the audit trigger.
create policy "audit_log: admin read"
  on public.audit_log for select to authenticated
  using ((select private.is_admin()));

-- code_counters: internal. No direct access for signed-in users.
create policy "code_counters: no direct access"
  on private.code_counters for all to authenticated
  using (false)
  with check (false);

-- ---------------------------------------------------------------------
-- Leave balance view (runs with the caller's permissions, so RLS applies)
-- remaining = entitled + carried over - approved days in that leave year.
-- ---------------------------------------------------------------------
create view public.leave_balance_summary
with (security_invoker = true)
as
select
  b.user_id,
  b.leave_year,
  t.id   as leave_type_id,
  t.key  as leave_type,
  t.name as leave_type_name,
  b.entitled_days,
  b.carried_over_days,
  coalesce(sum(r.days) filter (where r.status = 'approved'), 0) as used_days,
  coalesce(sum(r.days) filter (where r.status = 'pending'),  0) as pending_days,
  b.entitled_days + b.carried_over_days
    - coalesce(sum(r.days) filter (where r.status = 'approved'), 0) as remaining_days
from public.leave_balances b
join public.leave_types t on t.id = b.leave_type_id
left join public.leave_requests r
       on r.user_id = b.user_id
      and r.leave_type_id = b.leave_type_id
      and private.leave_year_of(r.start_date) = b.leave_year  -- TBD: requests spanning two leave years
group by b.user_id, b.leave_year, t.id, t.key, t.name, b.entitled_days, b.carried_over_days;

revoke all on public.leave_balance_summary from anon;
grant select on public.leave_balance_summary to authenticated;
