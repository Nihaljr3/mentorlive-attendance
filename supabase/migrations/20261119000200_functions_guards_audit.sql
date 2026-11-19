-- =====================================================================
-- MENTORLIVE Attendance · Step 2 · Part 2: helper functions, guards, audit
-- Every function uses an empty search_path and fully qualified names.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------

-- Today's date in IST.
create or replace function private.today_ist()
returns date
language sql stable
set search_path = ''
as $$ select (now() at time zone 'Asia/Kolkata')::date $$;

-- True if the signed-in user holds an admin role and is active.
create or replace function private.is_admin()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.roles r    on r.id = ur.role_id
    join public.profiles p on p.id = ur.user_id
    where ur.user_id = (select auth.uid())
      and r.is_admin
      and p.is_active
  )
$$;

-- Working day = a working weekday (settings) that is not a public holiday.
create or replace function private.is_working_day(d date)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select extract(isodow from d)::smallint = any (s.working_weekdays)
         and not exists (select 1 from public.holidays h where h.holiday_date = d)
  from public.settings s
$$;

-- Number of working days in (from_exclusive, to_inclusive].
create or replace function private.working_days_between(from_exclusive date, to_inclusive date)
returns integer
language sql stable security definer
set search_path = ''
as $$
  select count(*)::integer
  from generate_series(from_exclusive + 1, to_inclusive, interval '1 day') as g(d)
  where private.is_working_day(g.d::date)
$$;

-- Leave year a date belongs to (the calendar year in which that leave year starts).
-- TBD: leave_year_start_month in settings (Jan-Dec or Apr-Mar).
create or replace function private.leave_year_of(d date)
returns integer
language sql stable security definer
set search_path = ''
as $$
  select case
           when extract(month from d) >= s.leave_year_start_month then extract(year from d)::integer
           else extract(year from d)::integer - 1
         end
  from public.settings s
$$;

-- Next code for an account type. Counters only go up: codes are never reused.
create or replace function private.next_user_code(p_account_type text)
returns text
language plpgsql security definer
set search_path = ''
as $$
declare
  v_prefix text;
  v_next   integer;
begin
  v_prefix := case p_account_type when 'admin' then 'MLA' when 'employee' then 'MLE' end;
  if v_prefix is null then
    raise exception 'Unknown account type: %', p_account_type using errcode = '22023';
  end if;

  update private.code_counters
     set last_value = last_value + 1
   where prefix = v_prefix
  returning last_value into v_next;

  return v_prefix || '-' || lpad(v_next::text, 4, '0');
end;
$$;

-- ---------------------------------------------------------------------
-- Generic triggers
-- ---------------------------------------------------------------------

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Records are never deleted, except by the leaver-retention job (step 8),
-- which must run as the server and set app.purge_mode = 'on' for its transaction.
create or replace function private.block_delete_unless_purge()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(current_setting('app.purge_mode', true), '') <> 'on' then
    raise exception 'Records in % cannot be deleted', tg_table_name using errcode = '42501';
  end if;
  return old;
end;
$$;

create or replace function private.block_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Records in % cannot be changed', tg_table_name using errcode = '42501';
end;
$$;

-- Audit log writer. Runs after every insert/update/delete on audited tables.
create or replace function private.audit_row()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_old jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_new jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  v_row jsonb := coalesce(v_new, v_old);
  v_id  text;
begin
  if tg_op = 'UPDATE' and v_old = v_new then
    return null;  -- nothing changed
  end if;

  v_id := case tg_table_name
            when 'leave_balances' then
              (v_row->>'user_id') || ':' || (v_row->>'leave_type_id') || ':' || (v_row->>'leave_year')
            else coalesce(v_row->>'id', v_row->>'event_id', v_row->>'user_id')
          end;

  insert into public.audit_log (table_name, record_id, action, actor_id, old_data, new_data)
  values (tg_table_name, v_id, tg_op, (select auth.uid()), v_old, v_new);

  return null;
end;
$$;

-- ---------------------------------------------------------------------
-- Profiles and roles
-- ---------------------------------------------------------------------

-- The database always assigns the code. Any value sent by the client is ignored.
create or replace function private.profiles_before_insert()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  new.employee_code := private.next_user_code(new.account_type);
  return new;
end;
$$;

create or replace function private.profiles_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.id <> old.id
     or new.employee_code <> old.employee_code
     or new.account_type <> old.account_type then
    raise exception 'Employee code and account type cannot be changed' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- Role must match the account type, and is fixed once set.
-- This is what stops an employee from ever being made an admin.
create or replace function private.user_roles_before_write()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_account_type text;
  v_role_admin   boolean;
begin
  if tg_op = 'UPDATE' then
    raise exception 'A user''s role cannot be changed' using errcode = '42501';
  end if;

  select account_type into v_account_type from public.profiles where id = new.user_id;
  select is_admin     into v_role_admin   from public.roles    where id = new.role_id;

  if v_account_type is null or v_role_admin is null then
    raise exception 'Unknown user or role' using errcode = '23503';
  end if;

  if v_role_admin <> (v_account_type = 'admin') then
    raise exception 'Role does not match account type (an employee cannot be an admin)' using errcode = '42501';
  end if;

  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Leave and correction requests
-- ---------------------------------------------------------------------

create or replace function private.leave_requests_before_insert()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_type_active boolean;
  v_user_active boolean;
begin
  if new.status <> 'pending' or new.decided_by is not null or new.decided_at is not null
     or new.decision_note is not null or new.escalated_at is not null then
    raise exception 'A new request must be pending' using errcode = '42501';
  end if;

  if (select auth.uid()) is not null and new.user_id <> (select auth.uid()) then
    raise exception 'You can only request leave for yourself' using errcode = '42501';
  end if;

  select is_active into v_user_active from public.profiles where id = new.user_id;
  if not coalesce(v_user_active, false) then
    raise exception 'Account is not active' using errcode = '42501';
  end if;

  select is_active into v_type_active from public.leave_types where id = new.leave_type_id;
  if not coalesce(v_type_active, false) then
    raise exception 'This leave type is not available' using errcode = '22023';
  end if;

  if new.start_date < private.today_ist() then
    raise exception 'Leave cannot be requested for a past date' using errcode = '22023';
  end if;

  -- days is always calculated here, never taken from the client.
  if new.is_half_day then
    if not private.is_working_day(new.start_date) then
      raise exception 'Half-day leave must be on a working day' using errcode = '22023';
    end if;
    new.days := 0.5;
  else
    new.days := private.working_days_between(new.start_date - 1, new.end_date);
    if new.days = 0 then
      raise exception 'The selected dates have no working days' using errcode = '22023';
    end if;
  end if;

  return new;
end;
$$;

create or replace function private.correction_requests_before_insert()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_window      integer;
  v_today       date := private.today_ist();
  v_user_active boolean;
begin
  if new.status <> 'pending' or new.decided_by is not null or new.decided_at is not null
     or new.decision_note is not null or new.escalated_at is not null then
    raise exception 'A new request must be pending' using errcode = '42501';
  end if;

  if (select auth.uid()) is not null and new.user_id <> (select auth.uid()) then
    raise exception 'You can only request corrections for yourself' using errcode = '42501';
  end if;

  select is_active into v_user_active from public.profiles where id = new.user_id;
  if not coalesce(v_user_active, false) then
    raise exception 'Account is not active' using errcode = '42501';
  end if;

  if new.work_date > v_today then
    raise exception 'Corrections cannot be made for a future date' using errcode = '22023';
  end if;

  select correction_window_working_days into v_window from public.settings;
  if private.working_days_between(new.work_date, v_today) > v_window then
    raise exception 'Corrections must be submitted within % working days of the date', v_window
      using errcode = '22023';
  end if;

  if (new.requested_check_in_at is not null
        and (new.requested_check_in_at at time zone 'Asia/Kolkata')::date <> new.work_date)
     or (new.requested_check_out_at is not null
        and (new.requested_check_out_at at time zone 'Asia/Kolkata')::date <> new.work_date) then
    raise exception 'Requested times must be on the correction date' using errcode = '22023';
  end if;

  return new;
end;
$$;

-- Decisions on leave and correction requests.
-- A signed-in admin may only set status (approved/rejected) and a note.
-- decided_by is always taken from the session. No one can decide their own request.
-- The server/scheduled jobs (no signed-in user) may set escalated_at.
-- TBD: employee cancelling a pending request; reversing an approved one.
create or replace function private.requests_before_update()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_ignore text[] := array['status', 'decision_note', 'decided_by', 'decided_at', 'updated_at'];
begin
  if old.status <> 'pending' then
    raise exception 'This request has already been decided' using errcode = '42501';
  end if;

  if v_uid is null then
    -- Server or scheduled job (e.g. escalation). Table constraints still apply.
    return new;
  end if;

  if not private.is_admin() then
    raise exception 'Only an admin can decide requests' using errcode = '42501';
  end if;

  if (to_jsonb(new) - v_ignore) <> (to_jsonb(old) - v_ignore) then
    raise exception 'Only the decision and note can be changed' using errcode = '42501';
  end if;

  if new.status not in ('approved', 'rejected') then
    raise exception 'Decision must be approved or rejected' using errcode = '22023';
  end if;

  if new.user_id = v_uid then
    raise exception 'You cannot approve or reject your own request' using errcode = '42501';
  end if;

  new.decided_by := v_uid;
  new.decided_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Attach triggers
-- ---------------------------------------------------------------------

-- updated_at
create trigger set_updated_at before update on public.departments         for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.profiles            for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.settings            for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.holidays            for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.leave_types         for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.leave_balances      for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.leave_requests      for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.correction_requests for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.attendance_days     for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.login_lockouts      for each row execute function private.set_updated_at();

-- profiles / roles
create trigger profiles_before_insert before insert on public.profiles for each row execute function private.profiles_before_insert();
create trigger profiles_before_update before update on public.profiles for each row execute function private.profiles_before_update();
create trigger user_roles_before_write before insert or update on public.user_roles for each row execute function private.user_roles_before_write();

-- requests
create trigger leave_requests_before_insert      before insert on public.leave_requests      for each row execute function private.leave_requests_before_insert();
create trigger leave_requests_before_update      before update on public.leave_requests      for each row execute function private.requests_before_update();
create trigger correction_requests_before_insert before insert on public.correction_requests for each row execute function private.correction_requests_before_insert();
create trigger correction_requests_before_update before update on public.correction_requests for each row execute function private.requests_before_update();

-- never deleted (except leaver-retention purge)
create trigger block_delete before delete on public.profiles                   for each row execute function private.block_delete_unless_purge();
create trigger block_delete before delete on public.user_roles                 for each row execute function private.block_delete_unless_purge();
create trigger block_delete before delete on public.leave_balances             for each row execute function private.block_delete_unless_purge();
create trigger block_delete before delete on public.leave_requests             for each row execute function private.block_delete_unless_purge();
create trigger block_delete before delete on public.correction_requests        for each row execute function private.block_delete_unless_purge();
create trigger block_delete before delete on public.attendance_days            for each row execute function private.block_delete_unless_purge();
create trigger block_delete before delete on public.attendance_events          for each row execute function private.block_delete_unless_purge();
create trigger block_delete before delete on public.attendance_event_locations for each row execute function private.block_delete_unless_purge();

-- immutable once written
create trigger block_update before update on public.attendance_events          for each row execute function private.block_update();
create trigger block_update before update on public.attendance_event_locations for each row execute function private.block_update();

-- audit log is append-only, always
create trigger block_update before update on public.audit_log for each row execute function private.block_update();
create or replace function private.block_audit_delete()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Audit log entries cannot be deleted' using errcode = '42501';
end;
$$;
create trigger block_delete before delete on public.audit_log for each row execute function private.block_audit_delete();

-- audit every change
-- (login_lockouts is not audited: it changes on every failed login.)
create trigger audit after insert or update or delete on public.profiles                   for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.user_roles                 for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.departments                for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.settings                   for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.holidays                   for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.leave_types                for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.leave_balances             for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.leave_requests             for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.correction_requests        for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.attendance_days            for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.attendance_events          for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.attendance_event_locations for each row execute function private.audit_row();
