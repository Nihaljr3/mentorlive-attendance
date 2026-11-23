-- =====================================================================
-- Attendance tracked from (decided 23 Nov 2026): official tracking starts
-- on 24 Nov 2026. Days before this date are never Pending, never in
-- Needs action, cannot be marked absent and are left out of reports and
-- payroll. Join dates are unchanged (they still drive leave pro-rating).
-- Empty setting = no extra limit (join date only). Reversible: set it to null.
-- =====================================================================

alter table public.settings add column if not exists attendance_start_date date;
update public.settings set attendance_start_date = date '2026-11-24' where attendance_start_date is null;

-- First day attendance is tracked (very old date when the setting is empty).
create or replace function private.tracking_start()
returns date
language sql stable security definer
set search_path = ''
as $$
  select coalesce((select attendance_start_date from public.settings limit 1), date '1900-01-01')
$$;

-- Is p_user expected to work on p_date? (working day, tracked, employed, active)
create or replace function private.expected_to_work(p_user uuid, p_date date)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select private.is_working_day(p_date)
     and p_date >= private.tracking_start()
     and exists (select 1 from public.profiles p
                 where p.id = p_user and p.is_active
                   and p.join_date <= p_date
                   and (p.exit_date is null or p.exit_date >= p_date))
$$;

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
    and g.d::date >= private.tracking_start()
  order by p.employee_code, g.d;
end;
$$;

revoke execute on function public.admin_report_days(date, date) from public, anon;
grant  execute on function public.admin_report_days(date, date) to authenticated;
