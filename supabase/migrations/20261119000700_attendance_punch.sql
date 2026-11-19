-- =====================================================================
-- MENTORLIVE Attendance · Step 5: check-in / check-out
-- One database function does every check, using the SERVER clock:
--   active account, working day, opening time, GPS accuracy, distance
--   from the office pin, and the in/out sequence. Then it records the
--   event, the location (admins only) and the day's status.
-- =====================================================================

-- Decided in step 5: start with a 100 m GPS accuracy limit.
update public.settings set gps_max_accuracy_m = 100 where gps_max_accuracy_m is null;

-- Early departure = at the last check-out, worked time < required time.
alter table public.attendance_days
  add column is_early_departure boolean not null default false;

-- Great-circle distance in metres (haversine).
create or replace function private.distance_m(lat1 double precision, lng1 double precision,
                                              lat2 double precision, lng2 double precision)
returns double precision
language sql immutable
set search_path = ''
as $$
  select 2 * 6371000 * asin(sqrt(
           power(sin(radians(lat2 - lat1) / 2), 2)
           + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)))
$$;

-- Worked minutes for a day = sum of (check-in -> next check-out) pairs.
-- Equals first check-in to last check-out minus the unpaid gaps between pairs.
-- Lunch is paid, so nothing is subtracted for it.
create or replace function private.worked_minutes(p_day_id uuid)
returns integer
language sql stable security definer
set search_path = ''
as $$
  select coalesce(floor(sum(extract(epoch from (e.next_at - e.occurred_at))) / 60), 0)::integer
  from (
    select event_type, occurred_at,
           lead(occurred_at) over w as next_at,
           lead(event_type)  over w as next_type
    from public.attendance_events
    where attendance_day_id = p_day_id
    window w as (order by occurred_at, created_at)
  ) e
  where e.event_type = 'check_in' and e.next_type = 'check_out'
$$;

-- Core logic with an explicit user and time (so it can be tested).
-- NOT callable by users; only through public.attendance_punch below.
create or replace function private.attendance_punch_at(
  p_user       uuid,
  p_kind       text,
  p_lat        double precision,
  p_lng        double precision,
  p_accuracy   double precision,
  p_at         timestamptz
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
  v_worked   integer;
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

  -- Working day?
  select name into v_holiday from public.holidays where holiday_date = v_date;
  if v_holiday is not null then
    return jsonb_build_object('ok', false, 'error', 'holiday', 'holiday', v_holiday);
  end if;
  if not (extract(isodow from v_date)::smallint = any (s.working_weekdays)) then
    return jsonb_build_object('ok', false, 'error', 'weekly_off');
  end if;

  -- Location reading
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

  -- Lock today's row so two taps cannot race.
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
      insert into public.attendance_days (user_id, work_date, status, first_check_in_at, is_late)
      values (p_user, v_date, 'incomplete', p_at,
              v_time >= s.late_after + interval '1 minute')   -- 9:40 => on time until 9:40:59
      returning * into v_day;
    else
      update public.attendance_days
         set status            = 'incomplete',
             is_late           = case when first_check_in_at is null
                                      then v_time >= s.late_after + interval '1 minute' else is_late end,
             first_check_in_at = coalesce(first_check_in_at, p_at)
       where id = v_day.id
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

  if p_kind = 'check_out' then
    v_worked := private.worked_minutes(v_day.id);
    update public.attendance_days
       set last_check_out_at  = p_at,
           worked_minutes     = v_worked,
           status             = case when is_late then 'late' else 'present' end,
           is_early_departure = v_worked < s.required_work_minutes
     where id = v_day.id
    returning * into v_day;
  end if;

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

-- What the app calls. User = the signed-in session; time = the server clock.
create or replace function public.attendance_punch(
  p_kind        text,
  p_latitude    double precision,
  p_longitude   double precision,
  p_accuracy_m  double precision
)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  return private.attendance_punch_at(v_uid, p_kind, p_latitude, p_longitude, p_accuracy_m, now());
end;
$$;

revoke execute on function private.attendance_punch_at(uuid, text, double precision, double precision, double precision, timestamptz)
  from public, anon, authenticated;
revoke execute on function private.worked_minutes(uuid) from public, anon;
revoke execute on function private.distance_m(double precision, double precision, double precision, double precision) from public, anon;
grant  execute on function private.worked_minutes(uuid) to authenticated, service_role;
grant  execute on function private.distance_m(double precision, double precision, double precision, double precision) to authenticated, service_role;

revoke execute on function public.attendance_punch(text, double precision, double precision, double precision) from public, anon;
grant  execute on function public.attendance_punch(text, double precision, double precision, double precision) to authenticated;
