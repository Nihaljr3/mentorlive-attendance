-- =====================================================================
-- MENTORLIVE Attendance · Step 7: leave and corrections
--   * leave year Jan-Dec, pro-rated balances, created automatically
--   * leave rules: half-day session, no overlap, same leave year,
--     today only if not checked in, no negative balance
--   * employee can cancel own pending request
--   * approval effects: full-day leave -> "On leave"; correction ->
--     correction events + day recalculated
--   * one recalculation function for a day (used by check-in/out too),
--     aware of approved half-day leave
-- =====================================================================

-- ---------------------------------------------------------------------
-- Settings decided in step 7
-- ---------------------------------------------------------------------
update public.settings
   set leave_year_start_month    = 1,
       leave_prorate_new_joiners = true,
       document_allowed_types    = coalesce(document_allowed_types, '{application/pdf,image/jpeg,image/png}'),
       document_max_mb           = coalesce(document_max_mb, 5);

-- Keep the storage bucket limits in step with the settings.
create or replace function private.sync_document_bucket()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  update storage.buckets
     set file_size_limit    = case when new.document_max_mb is null then null else new.document_max_mb::bigint * 1024 * 1024 end,
         allowed_mime_types = new.document_allowed_types
   where id = 'leave-documents';
  return null;
end;
$$;
create trigger sync_document_bucket after insert or update of document_max_mb, document_allowed_types on public.settings
  for each row execute function private.sync_document_bucket();
update public.settings set document_max_mb = document_max_mb;  -- fire once

-- ---------------------------------------------------------------------
-- Balances
-- ---------------------------------------------------------------------

-- Entitlement for a type in a leave year, pro-rated for the join year.
create or replace function private.entitlement_for(p_annual numeric, p_join date, p_year integer)
returns numeric
language sql stable security definer
set search_path = ''
as $$
  select case
    when p_annual is null then null
    when s.leave_prorate_new_joiners and private.leave_year_of(p_join) = p_year then
      round(p_annual * (12 - ((extract(month from p_join)::int - s.leave_year_start_month + 12) % 12)) / 12.0 * 2) / 2
    else p_annual
  end
  from public.settings s
$$;

-- Create missing balance rows for a person and leave year (paid types only).
create or replace function private.ensure_leave_balances(p_user uuid, p_year integer)
returns void
language sql security definer
set search_path = ''
as $$
  insert into public.leave_balances (user_id, leave_type_id, leave_year, entitled_days)
  select p.id, t.id, p_year, private.entitlement_for(t.annual_days, p.join_date, p_year)
  from public.profiles p
  cross join public.leave_types t
  where p.id = p_user
    and t.is_paid and t.is_active and t.annual_days is not null
    and private.leave_year_of(p.join_date) <= p_year
  on conflict (user_id, leave_type_id, leave_year) do nothing
$$;

create or replace function private.profiles_after_insert()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.ensure_leave_balances(new.id, private.leave_year_of(private.today_ist()));
  return null;
end;
$$;
create trigger profiles_after_insert after insert on public.profiles
  for each row execute function private.profiles_after_insert();

-- Backfill everyone for the current leave year.
select private.ensure_leave_balances(id, private.leave_year_of(private.today_ist())) from public.profiles;

-- Remaining days for a type/year, counting approved AND pending requests.
create or replace function private.leave_remaining(p_user uuid, p_type uuid, p_year integer, p_exclude uuid default null)
returns numeric
language sql stable security definer
set search_path = ''
as $$
  select coalesce(b.entitled_days + b.carried_over_days, 0)
         - coalesce((select sum(r.days) from public.leave_requests r
                     where r.user_id = p_user and r.leave_type_id = p_type
                       and r.status in ('approved', 'pending')
                       and private.leave_year_of(r.start_date) = p_year
                       and r.id is distinct from p_exclude), 0)
  from (select 1) x
  left join public.leave_balances b
    on b.user_id = p_user and b.leave_type_id = p_type and b.leave_year = p_year
$$;

-- ---------------------------------------------------------------------
-- Leave request rules (replaces the step 2 insert trigger function)
-- ---------------------------------------------------------------------
create or replace function private.leave_requests_before_insert()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_type        public.leave_types;
  v_user_active boolean;
  v_today       date := private.today_ist();
  v_year        integer;
  v_remaining   numeric;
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

  select * into v_type from public.leave_types where id = new.leave_type_id;
  if v_type.id is null or not v_type.is_active then
    raise exception 'This leave type is not available' using errcode = '22023';
  end if;

  if new.start_date < v_today then
    raise exception 'Leave cannot be requested for a past date' using errcode = '22023';
  end if;
  if new.start_date = v_today and exists (
       select 1 from public.attendance_events e
       join public.attendance_days d on d.id = e.attendance_day_id
       where d.user_id = new.user_id and d.work_date = v_today) then
    raise exception 'You have already checked in today, so leave cannot start today' using errcode = '22023';
  end if;

  v_year := private.leave_year_of(new.start_date);
  if private.leave_year_of(new.end_date) <> v_year then
    raise exception 'A request cannot cross into the next leave year. Make two requests.' using errcode = '22023';
  end if;

  if new.is_half_day and new.half_day_session is null then
    raise exception 'Choose morning or afternoon for a half day' using errcode = '22023';
  end if;

  if exists (select 1 from public.leave_requests r
             where r.user_id = new.user_id and r.status in ('pending', 'approved')
               and daterange(r.start_date, r.end_date, '[]') && daterange(new.start_date, new.end_date, '[]')) then
    raise exception 'You already have a leave request for some of these dates' using errcode = '22023';
  end if;

  -- days: always calculated here, never taken from the client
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

  if v_type.is_paid and v_type.annual_days is not null then
    perform private.ensure_leave_balances(new.user_id, v_year);
    v_remaining := private.leave_remaining(new.user_id, new.leave_type_id, v_year);
    if new.days > v_remaining then
      raise exception 'Not enough % left (% days). You can request unpaid leave instead.',
        lower(v_type.name), greatest(v_remaining, 0) using errcode = '22023';
    end if;
  end if;

  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Request updates: admin decides; owner may cancel while pending.
-- (replaces the step 2 function)
-- ---------------------------------------------------------------------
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
    return new;  -- server / scheduled job (e.g. escalation); table constraints still apply
  end if;

  if (to_jsonb(new) - v_ignore) <> (to_jsonb(old) - v_ignore) then
    raise exception 'Only the decision and note can be changed' using errcode = '42501';
  end if;

  -- Owner cancels their own pending request.
  if new.status = 'cancelled' and old.user_id = v_uid then
    new.decided_by := null;
    new.decided_at := null;
    return new;
  end if;

  if not private.is_admin() then
    raise exception 'Only an admin can decide requests' using errcode = '42501';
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
  else
    raise exception 'Unknown request type' using errcode = '22023';
  end if;
  get diagnostics v_n = row_count;
  if v_n = 0 then raise exception 'Request not found or no longer pending' using errcode = '22023'; end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Corrections: one pending per date (adds to the step 2 checks)
-- ---------------------------------------------------------------------
create or replace function private.correction_one_pending()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.correction_requests
             where user_id = new.user_id and work_date = new.work_date and status = 'pending') then
    raise exception 'You already have a pending correction for this date' using errcode = '22023';
  end if;
  return new;
end;
$$;
create trigger correction_one_pending before insert on public.correction_requests
  for each row execute function private.correction_one_pending();

-- ---------------------------------------------------------------------
-- Day recalculation (single source of truth for a day's numbers)
-- ---------------------------------------------------------------------

-- Approved half-day session for a person/date, or null.
create or replace function private.half_day_session(p_user uuid, p_date date)
returns text
language sql stable security definer
set search_path = ''
as $$
  select half_day_session from public.leave_requests
  where user_id = p_user and status = 'approved' and is_half_day and start_date = p_date
  limit 1
$$;

create or replace function private.on_full_day_leave(p_user uuid, p_date date)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (select 1 from public.leave_requests
                 where user_id = p_user and status = 'approved' and not is_half_day
                   and p_date between start_date and end_date)
$$;

-- Recalculate first in, last out, worked minutes, late, early and status from the events.
-- Pairs: a check-in opens a period, the next check-out closes it; an extra check-in while
-- open is ignored (the earlier one counts); an extra check-out extends the last period.
create or replace function private.recompute_day(p_day_id uuid)
returns public.attendance_days
language plpgsql security definer
set search_path = ''
as $$
declare
  s          public.settings;
  d          public.attendance_days;
  e          record;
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
        v_open := null;
        v_last_end := e.occurred_at;
      elsif v_last_end is not null then
        v_total := v_total + extract(epoch from (e.occurred_at - v_last_end));
        v_last_end := e.occurred_at;
      end if;
      v_last_out := greatest(coalesce(v_last_out, e.occurred_at), e.occurred_at);
    end if;
  end loop;

  if v_first is null then
    return d;  -- no check-in yet: leave status as it is
  end if;

  v_half     := private.half_day_session(d.user_id, d.work_date);
  v_required := case when v_half is not null then s.required_work_minutes / 2 else s.required_work_minutes end;
  v_late_at  := case when v_half = 'morning' then s.lunch_end else s.late_after end;
  v_late     := (v_first at time zone 'Asia/Kolkata')::time >= v_late_at + interval '1 minute';
  v_status   := case when v_open is not null then 'incomplete' when v_late then 'late' else 'present' end;

  update public.attendance_days
     set first_check_in_at    = v_first,
         last_check_out_at    = case when v_last_out >= v_first then v_last_out else null end,
         worked_minutes       = floor(v_total / 60)::integer,
         is_late              = v_late,
         is_early_departure   = v_open is null and floor(v_total / 60) < v_required,
         status               = v_status,
         absence_confirmed_by = null,
         absence_confirmed_at = null
   where id = p_day_id
  returning * into d;
  return d;
end;
$$;

-- ---------------------------------------------------------------------
-- Check-in / check-out now uses recompute_day and knows about leave.
-- (replaces the step 5 function; same checks and results)
-- ---------------------------------------------------------------------
create or replace function private.attendance_punch_at(
  p_user uuid, p_kind text, p_lat double precision, p_lng double precision,
  p_accuracy double precision, p_at timestamptz
)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  s          public.settings;
  v_profile  public.profiles;
  v_day      public.attendance_days;
  v_date     date := (p_at at time zone 'Asia/Kolkata')::date;
  v_time     time := (p_at at time zone 'Asia/Kolkata')::time;
  v_holiday  text;
  v_dist     double precision;
  v_last     text;
  v_event    uuid;
begin
  if p_kind not in ('check_in', 'check_out') then
    return jsonb_build_object('ok', false, 'error', 'invalid_request');
  end if;

  select * into v_profile from public.profiles where id = p_user;
  if not found or not v_profile.is_active
     or (v_profile.exit_date is not null and v_profile.exit_date < v_date) then
    return jsonb_build_object('ok', false, 'error', 'inactive');
  end if;

  select * into s from public.settings;

  select name into v_holiday from public.holidays where holiday_date = v_date;
  if v_holiday is not null then
    return jsonb_build_object('ok', false, 'error', 'holiday', 'holiday', v_holiday);
  end if;
  if not (extract(isodow from v_date)::smallint = any (s.working_weekdays)) then
    return jsonb_build_object('ok', false, 'error', 'weekly_off');
  end if;
  if private.on_full_day_leave(p_user, v_date) then
    return jsonb_build_object('ok', false, 'error', 'on_leave');
  end if;

  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180
     or (p_accuracy is not null and p_accuracy < 0) then
    return jsonb_build_object('ok', false, 'error', 'invalid_location');
  end if;
  if s.gps_max_accuracy_m is not null and (p_accuracy is null or p_accuracy > s.gps_max_accuracy_m) then
    return jsonb_build_object('ok', false, 'error', 'weak_gps',
                              'accuracy_m', round(coalesce(p_accuracy, -1)), 'limit_m', s.gps_max_accuracy_m);
  end if;

  v_dist := private.distance_m(s.office_latitude, s.office_longitude, p_lat, p_lng);
  if v_dist > s.geofence_radius_m then
    return jsonb_build_object('ok', false, 'error', 'outside',
                              'distance_m', round(v_dist), 'limit_m', s.geofence_radius_m);
  end if;

  select * into v_day from public.attendance_days
   where user_id = p_user and work_date = v_date
   for update;

  if found then
    select event_type into v_last from public.attendance_events
     where attendance_day_id = v_day.id
     order by occurred_at desc, created_at desc
     limit 1;
  end if;

  if p_kind = 'check_in' then
    if v_time < s.check_in_opens_at then
      return jsonb_build_object('ok', false, 'error', 'too_early', 'opens_at', to_char(s.check_in_opens_at, 'HH24:MI'));
    end if;
    if v_last = 'check_in' then
      return jsonb_build_object('ok', false, 'error', 'already_checked_in');
    end if;
    if v_day.id is not null and v_day.status = 'absent' then
      return jsonb_build_object('ok', false, 'error', 'marked_absent');
    end if;
    if v_day.id is null then
      insert into public.attendance_days (user_id, work_date, status)
      values (p_user, v_date, 'incomplete')
      returning * into v_day;
    end if;
  else
    if v_last is distinct from 'check_in' then
      return jsonb_build_object('ok', false, 'error', 'not_checked_in');
    end if;
  end if;

  insert into public.attendance_events (attendance_day_id, user_id, event_type, occurred_at)
  values (v_day.id, p_user, p_kind, p_at)
  returning id into v_event;

  insert into public.attendance_event_locations (event_id, latitude, longitude, accuracy_m, distance_from_office_m)
  values (v_event, p_lat, p_lng, p_accuracy, v_dist);

  v_day := private.recompute_day(v_day.id);

  return jsonb_build_object(
    'ok', true,
    'kind', p_kind,
    'at', p_at,
    'status', v_day.status,
    'is_late', v_day.is_late,
    'is_early_departure', v_day.is_early_departure,
    'worked_minutes', v_day.worked_minutes,
    'distance_m', round(v_dist));
end;
$$;
revoke execute on function private.attendance_punch_at(uuid, text, double precision, double precision, double precision, timestamptz)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Effects of an approval
-- ---------------------------------------------------------------------
create or replace function private.leave_after_update()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_d date;
begin
  if new.status = 'approved' and old.status = 'pending' then
    perform set_config('app.actor_id', coalesce(new.decided_by::text, ''), true);
    if not new.is_half_day then
      for v_d in select g::date from generate_series(new.start_date, new.end_date, interval '1 day') g loop
        continue when not private.is_working_day(v_d);
        insert into public.attendance_days (user_id, work_date, status)
        values (new.user_id, v_d, 'on_leave')
        on conflict (user_id, work_date) do update
          set status = 'on_leave', absence_confirmed_by = null, absence_confirmed_at = null
          where public.attendance_days.status in ('pending', 'absent');
      end loop;
    else
      -- half day: recalculate if they already have events that day
      perform private.recompute_day(id) from public.attendance_days
       where user_id = new.user_id and work_date = new.start_date;
    end if;
  end if;
  return null;
end;
$$;
create trigger leave_after_update after update of status on public.leave_requests
  for each row execute function private.leave_after_update();

create or replace function private.correction_after_update()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_day public.attendance_days;
begin
  if new.status = 'approved' and old.status = 'pending' then
    perform set_config('app.actor_id', coalesce(new.decided_by::text, ''), true);

    select * into v_day from public.attendance_days
     where user_id = new.user_id and work_date = new.work_date for update;
    if v_day.id is null then
      insert into public.attendance_days (user_id, work_date, status)
      values (new.user_id, new.work_date, 'pending')
      returning * into v_day;
    end if;

    if new.requested_check_in_at is not null then
      insert into public.attendance_events (attendance_day_id, user_id, event_type, occurred_at, source, correction_request_id)
      values (v_day.id, new.user_id, 'check_in', new.requested_check_in_at, 'correction', new.id);
    end if;
    if new.requested_check_out_at is not null then
      insert into public.attendance_events (attendance_day_id, user_id, event_type, occurred_at, source, correction_request_id)
      values (v_day.id, new.user_id, 'check_out', new.requested_check_out_at, 'correction', new.id);
    end if;

    perform private.recompute_day(v_day.id);
  end if;
  return null;
end;
$$;
create trigger correction_after_update after update of status on public.correction_requests
  for each row execute function private.correction_after_update();

-- ---------------------------------------------------------------------
-- Pending requests for admins, with "overdue" (escalation) flag
-- ---------------------------------------------------------------------
create or replace function public.admin_pending_requests()
returns table (
  kind text, id uuid, user_id uuid, employee_code text, full_name text, account_type text,
  created_at timestamptz, overdue boolean,
  leave_type text, start_date date, end_date date, is_half_day boolean, half_day_session text, days numeric,
  remaining numeric, work_date date, requested_check_in_at timestamptz, requested_check_out_at timestamptz,
  reason text, document_path text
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
         null::date, null::timestamptz, null::timestamptz, r.reason, r.document_path
  from public.leave_requests r
  join public.profiles p on p.id = r.user_id
  join public.leave_types t on t.id = r.leave_type_id
  where r.status = 'pending'
  union all
  select 'correction'::text, c.id, c.user_id, p.employee_code, p.full_name, p.account_type, c.created_at,
         private.working_days_between((c.created_at at time zone 'Asia/Kolkata')::date, v_today) > v_limit,
         null, null, null, null, null, null, null,
         c.work_date, c.requested_check_in_at, c.requested_check_out_at, c.reason, null
  from public.correction_requests c
  join public.profiles p on p.id = c.user_id
  where c.status = 'pending'
  order by 7;
end;
$$;

-- ---------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------
revoke execute on function private.entitlement_for(numeric, date, integer) from public, anon;
revoke execute on function private.ensure_leave_balances(uuid, integer) from public, anon, authenticated;
revoke execute on function private.leave_remaining(uuid, uuid, integer, uuid) from public, anon;
revoke execute on function private.recompute_day(uuid) from public, anon, authenticated;
revoke execute on function private.half_day_session(uuid, date) from public, anon;
revoke execute on function private.on_full_day_leave(uuid, date) from public, anon;
grant  execute on function private.entitlement_for(numeric, date, integer) to authenticated;
grant  execute on function private.leave_remaining(uuid, uuid, integer, uuid) to authenticated;
grant  execute on function private.half_day_session(uuid, date) to authenticated;
grant  execute on function private.on_full_day_leave(uuid, date) to authenticated;

revoke execute on function public.cancel_my_request(text, uuid) from public, anon;
grant  execute on function public.cancel_my_request(text, uuid) to authenticated;
revoke execute on function public.admin_pending_requests() from public, anon;
grant  execute on function public.admin_pending_requests() to authenticated;
