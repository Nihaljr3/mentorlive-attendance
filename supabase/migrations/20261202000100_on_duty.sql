-- =====================================================================
-- MENTORLIVE Attendance · On Duty requests (2 Dec 2026)
-- Work done away from the office (client visit, meeting, ...), asked for
-- and approved like leave, but it never touches the leave balance.
--   * Units: Days (a date range; working days counted by the database)
--            or Hours (one working day, from-to time).
--   * Approved by an admin (HR; backup admin after the escalation window).
--     No one decides their own request. Pending requests can be cancelled.
--   * Approved full days: the day shows "On duty" (counts as worked, never
--     Pending, never late, never left early). Check-in is optional.
--   * Approved hours: the hours count toward the required time, and if they
--     cover the on-time cut-off, a check-in after the duty ends is not late.
--   * Dates: future dates, or past dates within the correction window
--     (settings: correction_window_working_days, 2 by default).
-- TBD (owner to confirm): the rules above were chosen to match leave and
-- corrections; the duty types list is data (on_duty_types) and can be edited.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Duty types (data, not code)
-- ---------------------------------------------------------------------
create table public.on_duty_types (
  id          uuid primary key default gen_random_uuid(),
  key         text not null unique check (key ~ '^[a-z_]+$'),
  name        text not null check (length(btrim(name)) between 1 and 100),
  is_active   boolean not null default true,
  sort_order  smallint not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
insert into public.on_duty_types (key, name, sort_order) values
  ('client_visit', 'Client visit', 1),
  ('meeting',      'Meeting',      2),
  ('training',     'Training or event', 3),
  ('field_work',   'Field work',   4),
  ('other',        'Other',        5);

-- ---------------------------------------------------------------------
-- Requests
-- ---------------------------------------------------------------------
create table public.on_duty_requests (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references public.profiles (id) on delete restrict,
  duty_type_id    uuid not null references public.on_duty_types (id) on delete restrict,
  unit            text not null check (unit in ('days', 'hours')),
  start_date      date not null,
  end_date        date not null,
  start_time      time,            -- hours only (IST)
  end_time        time,            -- hours only (IST)
  days            numeric(5,1),    -- days only; calculated by the database
  minutes         integer,         -- hours only; calculated by the database
  reason          text not null check (length(btrim(reason)) between 1 and 1000),
  status          text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  decided_by      uuid references public.profiles (id) on delete restrict,
  decided_at      timestamptz,
  decision_note   text check (decision_note is null or length(decision_note) <= 1000),
  escalated_at    timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint on_duty_dates_order check (end_date >= start_date),
  constraint on_duty_unit_shape check (
    (unit = 'days'  and start_time is null and end_time is null) or
    (unit = 'hours' and start_date = end_date and start_time is not null and end_time is not null and end_time > start_time)),
  constraint on_duty_no_self_decision check (decided_by is null or decided_by <> user_id),
  constraint on_duty_decision_complete check (
    (status in ('approved', 'rejected')) = (decided_by is not null and decided_at is not null))
);
create index on_duty_requests_user_idx   on public.on_duty_requests (user_id, start_date);
create index on_duty_requests_status_idx on public.on_duty_requests (status, created_at);

-- A day can now be "On duty".
alter table public.attendance_days drop constraint attendance_days_status_check;
alter table public.attendance_days add constraint attendance_days_status_check check (status in (
  'pending', 'present', 'late', 'incomplete', 'absent',
  'on_leave', 'half_day_leave', 'holiday', 'weekly_off', 'on_duty'));

-- ---------------------------------------------------------------------
-- Request rules (always checked here, never trusted from the browser)
-- ---------------------------------------------------------------------
create or replace function private.on_duty_before_insert()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_type_active boolean;
  v_user_active boolean;
  v_today       date := private.today_ist();
  v_window      integer;
begin
  if new.status <> 'pending' or new.decided_by is not null or new.decided_at is not null
     or new.decision_note is not null or new.escalated_at is not null then
    raise exception 'A new request must be pending' using errcode = '42501';
  end if;

  if (select auth.uid()) is not null and new.user_id <> (select auth.uid()) then
    raise exception 'You can only request on duty for yourself' using errcode = '42501';
  end if;

  select is_active into v_user_active from public.profiles where id = new.user_id;
  if not coalesce(v_user_active, false) then
    raise exception 'Account is not active' using errcode = '42501';
  end if;

  select is_active into v_type_active from public.on_duty_types where id = new.duty_type_id;
  if not coalesce(v_type_active, false) then
    raise exception 'This on duty type is not available' using errcode = '22023';
  end if;

  -- Past dates only within the correction window (same rule as corrections).
  select correction_window_working_days into v_window from public.settings;
  if new.start_date < v_today and private.working_days_between(new.start_date, v_today) > v_window then
    raise exception 'On duty for a past date must be requested within % working days', v_window using errcode = '22023';
  end if;

  if new.unit = 'hours' then
    new.end_date := new.start_date;
    if new.start_time is null or new.end_time is null or new.end_time <= new.start_time then
      raise exception 'The end time must be after the start time' using errcode = '22023';
    end if;
    if not private.is_working_day(new.start_date) then
      raise exception 'On duty hours must be on a working day' using errcode = '22023';
    end if;
    new.minutes := (extract(epoch from (new.end_time - new.start_time)) / 60)::integer;
    new.days := null;
  else
    new.start_time := null;
    new.end_time := null;
    new.minutes := null;
    new.days := private.working_days_between(new.start_date - 1, new.end_date);
    if new.days = 0 then
      raise exception 'The selected dates have no working days' using errcode = '22023';
    end if;
  end if;

  -- No overlap with another pending/approved on duty request
  -- (two hour requests on the same day may sit side by side).
  if exists (select 1 from public.on_duty_requests r
             where r.user_id = new.user_id and r.status in ('pending', 'approved')
               and daterange(r.start_date, r.end_date, '[]') && daterange(new.start_date, new.end_date, '[]')
               and (r.unit = 'days' or new.unit = 'days'
                    or (r.start_time < new.end_time and new.start_time < r.end_time))) then
    raise exception 'You already have an on duty request for this time' using errcode = '22023';
  end if;

  -- No overlap with leave: full days clash with any leave; hours clash with full-day leave.
  if exists (select 1 from public.leave_requests l
             where l.user_id = new.user_id and l.status in ('pending', 'approved')
               and daterange(l.start_date, l.end_date, '[]') && daterange(new.start_date, new.end_date, '[]')
               and (new.unit = 'days' or not l.is_half_day)) then
    raise exception 'You have leave on some of these dates' using errcode = '22023';
  end if;

  return new;
end;
$$;

create trigger set_updated_at before update on public.on_duty_types    for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.on_duty_requests for each row execute function private.set_updated_at();
create trigger on_duty_requests_before_insert before insert on public.on_duty_requests
  for each row execute function private.on_duty_before_insert();
-- Same rules as leave and corrections: admin decides others; owner cancels while pending.
create trigger on_duty_requests_before_update before update on public.on_duty_requests
  for each row execute function private.requests_before_update();
create trigger block_delete before delete on public.on_duty_requests
  for each row execute function private.block_delete_unless_purge();
create trigger audit after insert or update or delete on public.on_duty_types
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.on_duty_requests
  for each row execute function private.audit_row();

-- Leave cannot be asked for over approved/pending full on duty days either.
create or replace function private.leave_no_on_duty_clash()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.on_duty_requests r
             where r.user_id = new.user_id and r.status in ('pending', 'approved')
               and daterange(r.start_date, r.end_date, '[]') && daterange(new.start_date, new.end_date, '[]')
               and (r.unit = 'days' or not new.is_half_day)) then
    raise exception 'You have an on duty request on some of these dates' using errcode = '22023';
  end if;
  return new;
end;
$$;
create trigger leave_no_on_duty_clash before insert on public.leave_requests
  for each row execute function private.leave_no_on_duty_clash();

-- ---------------------------------------------------------------------
-- RLS: same pattern as leave
-- ---------------------------------------------------------------------
alter table public.on_duty_types    enable row level security;
alter table public.on_duty_requests enable row level security;

create policy "on_duty_types: signed-in can read"
  on public.on_duty_types for select to authenticated
  using (true);
create policy "on_duty_types: admin insert"
  on public.on_duty_types for insert to authenticated
  with check ((select private.is_admin()));
create policy "on_duty_types: admin update"
  on public.on_duty_types for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "on_duty_requests: read own or admin"
  on public.on_duty_requests for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy "on_duty_requests: submit own"
  on public.on_duty_requests for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "on_duty_requests: admin decides others"
  on public.on_duty_requests for update to authenticated
  using ((select private.is_admin()) and user_id <> (select auth.uid()))
  with check ((select private.is_admin()) and user_id <> (select auth.uid()));

revoke all on public.on_duty_types, public.on_duty_requests from anon;
grant select, insert, update, delete on public.on_duty_types, public.on_duty_requests to authenticated;
revoke truncate, references, trigger on public.on_duty_types, public.on_duty_requests from authenticated;
grant all on public.on_duty_types, public.on_duty_requests to service_role;

-- ---------------------------------------------------------------------
-- Helpers used by the day calculation
-- ---------------------------------------------------------------------
create or replace function private.on_full_day_duty(p_user uuid, p_date date)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (select 1 from public.on_duty_requests
                 where user_id = p_user and status = 'approved' and unit = 'days'
                   and p_date between start_date and end_date)
$$;

-- Day recalculation, now aware of on duty (replaces the step 7 version;
-- unchanged for days without on duty).
create or replace function private.recompute_day(p_day_id uuid)
returns public.attendance_days
language plpgsql security definer
set search_path = ''
as $$
declare
  s          public.settings;
  d          public.attendance_days;
  e          record;
  w          record;
  v_open     timestamptz;
  v_last_end timestamptz;
  v_total    double precision := 0;
  v_first    timestamptz;
  v_last_out timestamptz;
  v_half     text;
  v_required integer;
  v_late_at  time;
  v_late     boolean;
  v_status   text;
  v_full_od  boolean;
  v_ranges   tstzrange[] := '{}';
  v_has_od   boolean := false;
begin
  select * into s from public.settings;
  select * into d from public.attendance_days where id = p_day_id;

  for e in select event_type, occurred_at from public.attendance_events
           where attendance_day_id = p_day_id order by occurred_at, created_at loop
    if e.event_type = 'check_in' then
      if v_open is null then v_open := e.occurred_at; end if;
      v_first := least(coalesce(v_first, e.occurred_at), e.occurred_at);
    else
      if v_open is not null then
        v_total := v_total + extract(epoch from (e.occurred_at - v_open));
        v_ranges := v_ranges || tstzrange(v_open, e.occurred_at);
        v_open := null;
        v_last_end := e.occurred_at;
      elsif v_last_end is not null then
        v_total := v_total + extract(epoch from (e.occurred_at - v_last_end));
        v_ranges := v_ranges || tstzrange(v_last_end, e.occurred_at);
        v_last_end := e.occurred_at;
      end if;
      v_last_out := greatest(coalesce(v_last_out, e.occurred_at), e.occurred_at);
    end if;
  end loop;

  if v_first is null then
    return d;  -- no check-in yet: leave status as it is (On duty days are set on approval)
  end if;

  v_full_od  := private.on_full_day_duty(d.user_id, d.work_date);
  v_half     := private.half_day_session(d.user_id, d.work_date);
  v_required := case when v_half is not null then s.required_work_minutes / 2 else s.required_work_minutes end;
  v_late_at  := case when v_half = 'morning' then s.lunch_end else s.late_after end;

  -- Approved on duty hours: count them as worked time (without double counting
  -- time also spent checked in), and move the on-time cut-off to the end of any
  -- duty that covers it.
  for w in select start_time, end_time from public.on_duty_requests
           where user_id = d.user_id and status = 'approved' and unit = 'hours' and start_date = d.work_date
           order by start_time loop
    v_has_od := true;
    v_ranges := v_ranges || tstzrange((d.work_date + w.start_time) at time zone 'Asia/Kolkata',
                                      (d.work_date + w.end_time) at time zone 'Asia/Kolkata');
    if w.start_time <= v_late_at + interval '1 minute' and w.end_time > v_late_at then
      v_late_at := w.end_time;
    end if;
  end loop;
  if v_has_od then
    select coalesce(sum(extract(epoch from (upper(x) - lower(x)))), 0) into v_total
      from unnest((select range_agg(r) from unnest(v_ranges) r)) x;
  end if;

  v_late     := not v_full_od and (v_first at time zone 'Asia/Kolkata')::time >= v_late_at + interval '1 minute';
  v_status   := case when v_full_od then 'on_duty'
                     when v_open is not null then 'incomplete'
                     when v_late then 'late' else 'present' end;

  update public.attendance_days
     set first_check_in_at    = v_first,
         last_check_out_at    = case when v_last_out >= v_first then v_last_out else null end,
         worked_minutes       = floor(v_total / 60)::integer,
         is_late              = v_late,
         is_early_departure   = not v_full_od and v_open is null and floor(v_total / 60) < v_required,
         status               = v_status,
         absence_confirmed_by = null,
         absence_confirmed_at = null
   where id = p_day_id
  returning * into d;
  return d;
end;
$$;

-- ---------------------------------------------------------------------
-- Effects of an approval
-- ---------------------------------------------------------------------
create or replace function private.on_duty_after_update()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_d date;
begin
  if new.status = 'approved' and old.status = 'pending' then
    perform set_config('app.actor_id', coalesce(new.decided_by::text, ''), true);
    if new.unit = 'days' then
      for v_d in select g::date from generate_series(new.start_date, new.end_date, interval '1 day') g loop
        continue when not private.is_working_day(v_d);
        insert into public.attendance_days (user_id, work_date, status)
        values (new.user_id, v_d, 'on_duty')
        on conflict (user_id, work_date) do update
          set status = 'on_duty', absence_confirmed_by = null, absence_confirmed_at = null
          where public.attendance_days.status in ('pending', 'absent');
      end loop;
    end if;
    -- days that already have check-ins are recalculated (on duty hours, or full day)
    perform private.recompute_day(id) from public.attendance_days
     where user_id = new.user_id and work_date between new.start_date and new.end_date;
  end if;
  return null;
end;
$$;
create trigger on_duty_after_update after update of status on public.on_duty_requests
  for each row execute function private.on_duty_after_update();

-- ---------------------------------------------------------------------
-- Cancel own pending request (adds on_duty)
-- ---------------------------------------------------------------------
create or replace function public.cancel_my_request(p_kind text, p_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_n   integer;
begin
  if v_uid is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  if p_kind = 'leave' then
    update public.leave_requests set status = 'cancelled' where id = p_id and user_id = v_uid and status = 'pending';
  elsif p_kind = 'correction' then
    update public.correction_requests set status = 'cancelled' where id = p_id and user_id = v_uid and status = 'pending';
  elsif p_kind = 'on_duty' then
    update public.on_duty_requests set status = 'cancelled' where id = p_id and user_id = v_uid and status = 'pending';
  else
    raise exception 'Unknown request type' using errcode = '22023';
  end if;
  get diagnostics v_n = row_count;
  if v_n = 0 then raise exception 'Request not found or no longer pending' using errcode = '22023'; end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Pending requests for admins (adds on duty columns, so it is recreated)
-- ---------------------------------------------------------------------
drop function public.admin_pending_requests();
create function public.admin_pending_requests()
returns table (
  kind text, id uuid, user_id uuid, employee_code text, full_name text, account_type text,
  created_at timestamptz, overdue boolean,
  leave_type text, start_date date, end_date date, is_half_day boolean, half_day_session text, days numeric,
  remaining numeric, work_date date, requested_check_in_at timestamptz, requested_check_out_at timestamptz,
  reason text, document_path text,
  duty_type text, duty_unit text, duty_start_time time, duty_end_time time, duty_minutes integer
)
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_today date := private.today_ist();
  v_limit integer;
begin
  if not private.is_admin() then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  select escalation_after_working_days into v_limit from public.settings;

  return query
  select 'leave'::text, r.id, r.user_id, p.employee_code, p.full_name, p.account_type, r.created_at,
         private.working_days_between((r.created_at at time zone 'Asia/Kolkata')::date, v_today) > v_limit,
         t.name, r.start_date, r.end_date, r.is_half_day, r.half_day_session, r.days,
         case when t.is_paid and t.annual_days is not null
              then private.leave_remaining(r.user_id, r.leave_type_id, private.leave_year_of(r.start_date), r.id) end,
         null::date, null::timestamptz, null::timestamptz, r.reason, r.document_path,
         null::text, null::text, null::time, null::time, null::integer
  from public.leave_requests r
  join public.profiles p on p.id = r.user_id
  join public.leave_types t on t.id = r.leave_type_id
  where r.status = 'pending'
  union all
  select 'correction'::text, c.id, c.user_id, p.employee_code, p.full_name, p.account_type, c.created_at,
         private.working_days_between((c.created_at at time zone 'Asia/Kolkata')::date, v_today) > v_limit,
         null, null, null, null, null, null, null,
         c.work_date, c.requested_check_in_at, c.requested_check_out_at, c.reason, null,
         null, null, null, null, null
  from public.correction_requests c
  join public.profiles p on p.id = c.user_id
  where c.status = 'pending'
  union all
  select 'on_duty'::text, o.id, o.user_id, p.employee_code, p.full_name, p.account_type, o.created_at,
         private.working_days_between((o.created_at at time zone 'Asia/Kolkata')::date, v_today) > v_limit,
         null, o.start_date, o.end_date, null, null, o.days, null,
         null, null, null, o.reason, null,
         t.name, o.unit, o.start_time, o.end_time, o.minutes
  from public.on_duty_requests o
  join public.profiles p on p.id = o.user_id
  join public.on_duty_types t on t.id = o.duty_type_id
  where o.status = 'pending'
  order by 7;
end;
$$;
revoke execute on function public.admin_pending_requests() from public, anon;
grant  execute on function public.admin_pending_requests() to authenticated;

-- ---------------------------------------------------------------------
-- Daily job: escalations (adds on duty)
-- ---------------------------------------------------------------------
create or replace function public.job_escalations()
returns table (kind text, id uuid, user_id uuid, full_name text, employee_code text, detail text)
language plpgsql security definer
set search_path = ''
as $$
declare
  v_today date := private.today_ist();
  v_limit integer;
begin
  select escalation_after_working_days into v_limit from public.settings;

  return query
  with esc as (
    update public.leave_requests r set escalated_at = now()
     where r.status = 'pending' and r.escalated_at is null
       and private.working_days_between((r.created_at at time zone 'Asia/Kolkata')::date, v_today) > v_limit
    returning r.id, r.user_id, r.start_date, r.end_date, r.leave_type_id
  )
  select 'leave'::text, e.id, e.user_id, p.full_name, p.employee_code,
         t.name || ', ' || to_char(e.start_date, 'DD Mon YYYY')
           || case when e.end_date <> e.start_date then ' - ' || to_char(e.end_date, 'DD Mon YYYY') else '' end
  from esc e join public.profiles p on p.id = e.user_id join public.leave_types t on t.id = e.leave_type_id;

  return query
  with esc as (
    update public.correction_requests c set escalated_at = now()
     where c.status = 'pending' and c.escalated_at is null
       and private.working_days_between((c.created_at at time zone 'Asia/Kolkata')::date, v_today) > v_limit
    returning c.id, c.user_id, c.work_date
  )
  select 'correction'::text, e.id, e.user_id, p.full_name, p.employee_code,
         'Correction, ' || to_char(e.work_date, 'DD Mon YYYY')
  from esc e join public.profiles p on p.id = e.user_id;

  return query
  with esc as (
    update public.on_duty_requests o set escalated_at = now()
     where o.status = 'pending' and o.escalated_at is null
       and private.working_days_between((o.created_at at time zone 'Asia/Kolkata')::date, v_today) > v_limit
    returning o.id, o.user_id, o.start_date, o.end_date, o.duty_type_id
  )
  select 'on_duty'::text, e.id, e.user_id, p.full_name, p.employee_code,
         'On duty (' || t.name || '), ' || to_char(e.start_date, 'DD Mon YYYY')
           || case when e.end_date <> e.start_date then ' - ' || to_char(e.end_date, 'DD Mon YYYY') else '' end
  from esc e join public.profiles p on p.id = e.user_id join public.on_duty_types t on t.id = e.duty_type_id;
end;
$$;

-- ---------------------------------------------------------------------
-- 1-year purge: also removes on duty requests (recreated with them)
-- ---------------------------------------------------------------------
create or replace function public.job_purge_leavers()
returns table (user_id uuid, employee_code text, outcome text, document_paths text[])
language plpgsql security definer
set search_path = ''
as $$
declare
  r        record;
  v_days   integer;
  v_events uuid[];
  v_paths  text[];
  v_uid    text;
begin
  select exit_record_retention_days into v_days from public.settings;
  perform set_config('app.purge_mode', 'on', true);

  for r in select p.id, p.employee_code from public.profiles p
            where p.exit_date is not null and p.exit_date < private.today_ist() - v_days loop
    if exists (select 1 from public.leave_requests where decided_by = r.id and leave_requests.user_id <> r.id)
       or exists (select 1 from public.correction_requests where decided_by = r.id and correction_requests.user_id <> r.id)
       or exists (select 1 from public.on_duty_requests where decided_by = r.id and on_duty_requests.user_id <> r.id)
       or exists (select 1 from public.attendance_days where absence_confirmed_by = r.id and attendance_days.user_id <> r.id) then
      user_id := r.id; employee_code := r.employee_code; outcome := 'kept_referenced'; document_paths := null;
      return next;
      continue;
    end if;

    v_uid := r.id::text;
    select array_agg(document_path) into v_paths from public.leave_requests
     where leave_requests.user_id = r.id and document_path is not null;
    select array_agg(e.id) into v_events from public.attendance_events e where e.user_id = r.id;

    update public.setup_tokens set created_by = null where created_by = r.id;
    update public.settings set updated_by = null where updated_by = r.id;

    delete from public.attendance_event_locations where event_id = any (coalesce(v_events, '{}'));
    delete from public.attendance_events where attendance_events.user_id = r.id;
    delete from public.attendance_days where attendance_days.user_id = r.id;
    delete from public.correction_requests where correction_requests.user_id = r.id;
    delete from public.on_duty_requests where on_duty_requests.user_id = r.id;
    delete from public.leave_requests where leave_requests.user_id = r.id;
    delete from public.leave_balances where leave_balances.user_id = r.id;
    delete from public.setup_tokens where setup_tokens.user_id = r.id;
    delete from public.login_lockouts where login_lockouts.employee_code = r.employee_code;
    delete from public.email_log where email_log.user_id = r.id;
    delete from public.user_roles where user_roles.user_id = r.id;
    delete from public.profiles where id = r.id;

    -- audit entries about them (including the ones the deletes above just wrote)
    delete from public.audit_log a
     where a.record_id = v_uid
        or a.record_id like v_uid || ':%'
        or a.actor_id = r.id
        or a.record_id = any (coalesce(v_events, '{}')::text[])
        or a.new_data->>'user_id' = v_uid
        or a.old_data->>'user_id' = v_uid;

    user_id := r.id; employee_code := r.employee_code; outcome := 'purged'; document_paths := v_paths;
    return next;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------
revoke execute on function private.on_duty_before_insert() from public, anon, authenticated;
revoke execute on function private.on_duty_after_update() from public, anon, authenticated;
revoke execute on function private.leave_no_on_duty_clash() from public, anon, authenticated;
revoke execute on function private.recompute_day(uuid) from public, anon, authenticated;
revoke execute on function private.on_full_day_duty(uuid, date) from public, anon;
grant  execute on function private.on_full_day_duty(uuid, date) to authenticated;
