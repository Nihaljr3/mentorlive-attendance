-- =====================================================================
-- MENTORLIVE Attendance · Step 9: report data
-- One row per person per date in a range (dates after today are cut off),
-- with the day's status and any approved leave covering it.
-- Admins only. No location data.
-- =====================================================================

create or replace function public.admin_report_days(p_from date, p_to date)
returns table (
  user_id uuid, employee_code text, full_name text, account_type text,
  department_id uuid, department text, work_date date,
  working_day boolean, holiday text, status text,
  first_check_in_at timestamptz, last_check_out_at timestamptz,
  is_late boolean, is_early_departure boolean, worked_minutes integer,
  leave_type text, leave_paid boolean, leave_fraction numeric
)
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_to date := least(p_to, private.today_ist());
begin
  if not private.is_admin() then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 366 then
    raise exception 'Choose a date range of up to 1 year' using errcode = '22023';
  end if;

  return query
  select p.id, p.employee_code, p.full_name, p.account_type,
         p.department_id, dep.name, g.d::date,
         private.is_working_day(g.d::date),
         h.name,
         coalesce(d.status,
                  case when h.name is not null then 'holiday'
                       when not private.is_working_day(g.d::date) then 'weekly_off'
                       when g.d::date = private.today_ist() then 'not_yet'
                       else 'pending' end),
         d.first_check_in_at, d.last_check_out_at,
         coalesce(d.is_late, false), coalesce(d.is_early_departure, false), d.worked_minutes,
         lv.name, lv.is_paid, lv.fraction
  from generate_series(p_from, v_to, interval '1 day') g(d)
  cross join public.profiles p
  left join public.departments dep on dep.id = p.department_id
  left join public.holidays h on h.holiday_date = g.d::date
  left join public.attendance_days d on d.user_id = p.id and d.work_date = g.d::date
  left join lateral (
    select t.name, t.is_paid, case when r.is_half_day then 0.5 else 1 end::numeric as fraction
    from public.leave_requests r join public.leave_types t on t.id = r.leave_type_id
    where r.user_id = p.id and r.status = 'approved'
      and g.d::date between r.start_date and r.end_date
      and private.is_working_day(g.d::date)
    limit 1
  ) lv on true
  where p.join_date <= g.d::date
    and (p.exit_date is null or p.exit_date >= g.d::date)
  order by p.employee_code, g.d;
end;
$$;

revoke execute on function public.admin_report_days(date, date) from public, anon;
grant  execute on function public.admin_report_days(date, date) to authenticated;
