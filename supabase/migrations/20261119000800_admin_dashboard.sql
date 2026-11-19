-- =====================================================================
-- MENTORLIVE Attendance · Step 6: admin dashboard
--   * admin_day_overview(date): everyone's status for one day
--   * admin_needs_action(): past working days that are Pending/Incomplete
--   * admin_set_absent(user, date, absent): confirm / undo an absence
-- All check private.is_admin() first. Absences are never automatic.
-- =====================================================================

-- Is p_user expected to work on p_date? (working day, employed, active)
create or replace function private.expected_to_work(p_user uuid, p_date date)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select private.is_working_day(p_date)
     and exists (select 1 from public.profiles p
                 where p.id = p_user and p.is_active
                   and p.join_date <= p_date
                   and (p.exit_date is null or p.exit_date >= p_date))
$$;

create or replace function public.admin_day_overview(p_date date)
returns table (
  user_id uuid, employee_code text, full_name text, account_type text, department text,
  expected boolean, status text, first_check_in_at timestamptz, last_check_out_at timestamptz,
  is_late boolean, is_early_departure boolean, worked_minutes integer,
  in_distance_m double precision, in_accuracy_m double precision,
  in_latitude double precision, in_longitude double precision
)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  return query
  select p.id, p.employee_code, p.full_name, p.account_type, dep.name,
         private.expected_to_work(p.id, p_date),
         coalesce(d.status, case when private.expected_to_work(p.id, p_date) then 'pending'
                                 when not private.is_working_day(p_date) then 'weekly_off' else null end),
         d.first_check_in_at, d.last_check_out_at,
         coalesce(d.is_late, false), coalesce(d.is_early_departure, false), d.worked_minutes,
         loc.distance_from_office_m, loc.accuracy_m, loc.latitude, loc.longitude
  from public.profiles p
  left join public.departments dep on dep.id = p.department_id
  left join public.attendance_days d on d.user_id = p.id and d.work_date = p_date
  left join lateral (
    select l.* from public.attendance_events e
    join public.attendance_event_locations l on l.event_id = e.id
    where e.attendance_day_id = d.id and e.event_type = 'check_in'
    order by e.occurred_at limit 1
  ) loc on true
  where p.join_date <= p_date
    and (p.exit_date is null or p.exit_date >= p_date)
    and (p.is_active or d.id is not null)
  order by p.account_type desc, p.employee_code;
end;
$$;

create or replace function public.admin_needs_action()
returns table (user_id uuid, employee_code text, full_name text, account_type text, work_date date, status text)
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_today date := private.today_ist();
begin
  if not private.is_admin() then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  return query
  select p.id, p.employee_code, p.full_name, p.account_type, g.d::date,
         coalesce(d.status, 'pending')
  from generate_series(v_today - 30, v_today - 1, interval '1 day') g(d)
  cross join public.profiles p
  left join public.attendance_days d on d.user_id = p.id and d.work_date = g.d::date
  where private.expected_to_work(p.id, g.d::date)
    and coalesce(d.status, 'pending') in ('pending', 'incomplete')
  order by g.d desc, p.employee_code;
end;
$$;

-- Confirm (p_absent = true) or undo (false) an absence for a past working day.
create or replace function public.admin_set_absent(p_user uuid, p_date date, p_absent boolean)
returns text
language plpgsql security definer
set search_path = ''
as $$
declare
  v_admin uuid := (select auth.uid());
  v_day   public.attendance_days;
begin
  if not private.is_admin() then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  if p_user = v_admin then
    raise exception 'You cannot change your own attendance' using errcode = '42501';
  end if;
  if p_date >= private.today_ist() then
    raise exception 'Only past days can be marked absent' using errcode = '22023';
  end if;
  if not private.expected_to_work(p_user, p_date) then
    raise exception 'That is not a working day for this person' using errcode = '22023';
  end if;

  select * into v_day from public.attendance_days where user_id = p_user and work_date = p_date for update;

  if p_absent then
    if v_day.id is not null and v_day.status <> 'pending' then
      raise exception 'Only a Pending day can be marked absent' using errcode = '22023';
    end if;
    if v_day.id is null then
      insert into public.attendance_days (user_id, work_date, status, absence_confirmed_by, absence_confirmed_at)
      values (p_user, p_date, 'absent', v_admin, now());
    else
      update public.attendance_days
         set status = 'absent', absence_confirmed_by = v_admin, absence_confirmed_at = now()
       where id = v_day.id;
    end if;
    return 'absent';
  else
    if v_day.id is null or v_day.status <> 'absent' then
      raise exception 'This day is not marked absent' using errcode = '22023';
    end if;
    update public.attendance_days
       set status = 'pending', absence_confirmed_by = null, absence_confirmed_at = null
     where id = v_day.id;
    return 'pending';
  end if;
end;
$$;

revoke execute on function private.expected_to_work(uuid, date) from public, anon;
grant  execute on function private.expected_to_work(uuid, date) to authenticated, service_role;
revoke execute on function public.admin_day_overview(date) from public, anon;
revoke execute on function public.admin_needs_action() from public, anon;
revoke execute on function public.admin_set_absent(uuid, date, boolean) from public, anon;
grant  execute on function public.admin_day_overview(date) to authenticated;
grant  execute on function public.admin_needs_action() to authenticated;
grant  execute on function public.admin_set_absent(uuid, date, boolean) to authenticated;
