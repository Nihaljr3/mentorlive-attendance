-- =====================================================================
-- MENTORLIVE Attendance · On Duty rules check
--
-- SAFE TO RUN: everything happens inside one transaction that is rolled
-- back at the end. No test users or rows are left behind.
--
-- How to run on STAGING: Supabase dashboard > SQL Editor > paste this file > Run.
-- Pass: the last result says "ALL ON DUTY CHECKS PASSED".
-- Fail: the editor shows an error starting with "FAIL:" naming the broken rule.
-- =====================================================================
begin;

-- Setup (as database owner): one HR admin, two employees.
insert into auth.users (id, aud, role, email) values
  ('a0000000-0000-4000-8000-0000000000d1', 'authenticated', 'authenticated', 'od-test-hr@example.invalid'),
  ('e0000000-0000-4000-8000-0000000000da', 'authenticated', 'authenticated', 'od-test-a@example.invalid'),
  ('e0000000-0000-4000-8000-0000000000db', 'authenticated', 'authenticated', 'od-test-b@example.invalid');
insert into public.profiles (id, account_type, full_name) values
  ('a0000000-0000-4000-8000-0000000000d1', 'admin',    'OD Test HR'),
  ('e0000000-0000-4000-8000-0000000000da', 'employee', 'OD Test A'),
  ('e0000000-0000-4000-8000-0000000000db', 'employee', 'OD Test B');
update public.profiles set join_date = private.today_ist() - 400
 where id in ('a0000000-0000-4000-8000-0000000000d1', 'e0000000-0000-4000-8000-0000000000da', 'e0000000-0000-4000-8000-0000000000db');
insert into public.user_roles (user_id, role_id)
select 'a0000000-0000-4000-8000-0000000000d1', id from public.roles where key = 'admin';
insert into public.user_roles (user_id, role_id)
select u, r.id from unnest(array['e0000000-0000-4000-8000-0000000000da', 'e0000000-0000-4000-8000-0000000000db']::uuid[]) u
cross join public.roles r where r.key = 'employee';

-- The next three working days after today (W1, W2, W3) and a past working day well outside the window.
create temp table od_days as
select (array_agg(d order by d))[1] as w1, (array_agg(d order by d))[2] as w2, (array_agg(d order by d))[3] as w3,
       (select max(g::date) from generate_series(private.today_ist() - 40, private.today_ist() - 20, interval '1 day') g
         where private.is_working_day(g::date)) as old_day
from (select g::date as d from generate_series(private.today_ist() + 1, private.today_ist() + 20, interval '1 day') g
      where private.is_working_day(g::date) limit 3) x;
grant select on od_days to authenticated;

-- ---------------------------------------------------------------------
-- Employee A submits
-- ---------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"e0000000-0000-4000-8000-0000000000da","role":"authenticated"}', true);
set local role authenticated;

do $$
declare
  w od_days;
  v_type uuid;
  v_days numeric;
  v_min  integer;
begin
  select * into w from od_days;
  select id into v_type from public.on_duty_types where key = 'client_visit';

  -- full day (W1) and hours (W2 09:30-11:00)
  insert into public.on_duty_requests (id, duty_type_id, unit, start_date, end_date, reason, days)
  values ('0d000000-0000-4000-8000-000000000001', v_type, 'days', w.w1, w.w1, 'Client visit at Calicut', 99);
  insert into public.on_duty_requests (id, duty_type_id, unit, start_date, end_date, start_time, end_time, reason, minutes)
  values ('0d000000-0000-4000-8000-000000000002', v_type, 'hours', w.w2, w.w2, '09:30', '11:00', 'Morning client meeting', 1);

  select days into v_days from public.on_duty_requests where id = '0d000000-0000-4000-8000-000000000001';
  if v_days <> 1 then raise exception 'FAIL: days should be calculated by the database (got %)', v_days; end if;
  select minutes into v_min from public.on_duty_requests where id = '0d000000-0000-4000-8000-000000000002';
  if v_min <> 90 then raise exception 'FAIL: minutes should be 90 (got %)', v_min; end if;

  -- overlapping full day is refused
  begin
    insert into public.on_duty_requests (duty_type_id, unit, start_date, end_date, reason)
    values (v_type, 'days', w.w1, w.w1, 'Again');
    raise exception 'FAIL: overlapping on duty accepted';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;

  -- overlapping hours on the same day are refused, side by side hours are fine
  begin
    insert into public.on_duty_requests (duty_type_id, unit, start_date, end_date, start_time, end_time, reason)
    values (v_type, 'hours', w.w2, w.w2, '10:30', '12:00', 'Overlap');
    raise exception 'FAIL: overlapping hours accepted';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;
  insert into public.on_duty_requests (id, duty_type_id, unit, start_date, end_date, start_time, end_time, reason)
  values ('0d000000-0000-4000-8000-000000000003', v_type, 'hours', w.w2, w.w2, '16:00', '17:00', 'Afternoon meeting');

  -- end before start is refused
  begin
    insert into public.on_duty_requests (duty_type_id, unit, start_date, end_date, start_time, end_time, reason)
    values (v_type, 'hours', w.w3, w.w3, '12:00', '11:00', 'Backwards');
    raise exception 'FAIL: end before start accepted';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;

  -- an old date outside the correction window is refused
  begin
    insert into public.on_duty_requests (duty_type_id, unit, start_date, end_date, reason)
    values (v_type, 'days', w.old_day, w.old_day, 'Too late');
    raise exception 'FAIL: old date accepted';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;

  -- leave on a full on duty day is refused
  begin
    insert into public.leave_requests (leave_type_id, start_date, end_date, reason, days)
    select id, w.w1, w.w1, 'Clash', 0 from public.leave_types where key = 'casual';
    raise exception 'FAIL: leave accepted on an on duty day';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;

  -- cannot submit for someone else
  begin
    insert into public.on_duty_requests (user_id, duty_type_id, unit, start_date, end_date, reason)
    values ('e0000000-0000-4000-8000-0000000000db', v_type, 'days', w.w3, w.w3, 'For B');
    raise exception 'FAIL: request for someone else accepted';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;

  -- cannot approve own request
  update public.on_duty_requests set status = 'approved' where id = '0d000000-0000-4000-8000-000000000001';
  if (select status from public.on_duty_requests where id = '0d000000-0000-4000-8000-000000000001') <> 'pending' then
    raise exception 'FAIL: employee approved own request';
  end if;

  -- cancel own pending request
  perform public.cancel_my_request('on_duty', '0d000000-0000-4000-8000-000000000003');
  if (select status from public.on_duty_requests where id = '0d000000-0000-4000-8000-000000000003') <> 'cancelled' then
    raise exception 'FAIL: cancel did not work';
  end if;
end $$;
reset role;

-- Employee B cannot see A's requests.
select set_config('request.jwt.claims', '{"sub":"e0000000-0000-4000-8000-0000000000db","role":"authenticated"}', true);
set local role authenticated;
do $$ begin
  if exists (select 1 from public.on_duty_requests where user_id = 'e0000000-0000-4000-8000-0000000000da') then
    raise exception 'FAIL: employee B can see A''s on duty requests';
  end if;
  begin
    perform public.admin_pending_requests();
    raise exception 'FAIL: employee could list pending requests';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;
end $$;
reset role;

-- ---------------------------------------------------------------------
-- HR approves
-- ---------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-0000000000d1","role":"authenticated"}', true);
set local role authenticated;
do $$
declare w od_days; n integer;
begin
  select * into w from od_days;
  select count(*) into n from public.admin_pending_requests() where kind = 'on_duty';
  if n <> 2 then raise exception 'FAIL: expected 2 pending on duty requests for HR, got %', n; end if;

  update public.on_duty_requests set status = 'approved', decision_note = 'OK'
   where id in ('0d000000-0000-4000-8000-000000000001', '0d000000-0000-4000-8000-000000000002');
  if (select count(*) from public.on_duty_requests where status = 'approved' and decided_by = 'a0000000-0000-4000-8000-0000000000d1') <> 2 then
    raise exception 'FAIL: HR approval not recorded';
  end if;
  if (select status from public.attendance_days where user_id = 'e0000000-0000-4000-8000-0000000000da' and work_date = w.w1) is distinct from 'on_duty' then
    raise exception 'FAIL: approved full day should show On duty';
  end if;
end $$;
reset role;

-- ---------------------------------------------------------------------
-- Day calculation (as owner, simulating check-ins on those days)
-- ---------------------------------------------------------------------
do $$
declare
  w od_days;
  v_day uuid;
  d public.attendance_days;
begin
  select * into w from od_days;

  -- W2: on duty 09:30-11:00, checks in 11:00, out 17:30 -> not late, worked = 1h30 + 6h30 = 8h00
  insert into public.attendance_days (user_id, work_date, status)
  values ('e0000000-0000-4000-8000-0000000000da', w.w2, 'incomplete') returning id into v_day;
  insert into public.attendance_events (attendance_day_id, user_id, event_type, occurred_at) values
    (v_day, 'e0000000-0000-4000-8000-0000000000da', 'check_in',  (w.w2 + time '11:00') at time zone 'Asia/Kolkata'),
    (v_day, 'e0000000-0000-4000-8000-0000000000da', 'check_out', (w.w2 + time '17:30') at time zone 'Asia/Kolkata');
  d := private.recompute_day(v_day);
  if d.is_late then raise exception 'FAIL: check-in after morning on duty counted as late'; end if;
  if d.worked_minutes <> 480 then raise exception 'FAIL: worked minutes should include on duty (expected 480, got %)', d.worked_minutes; end if;
  if d.status <> 'present' then raise exception 'FAIL: expected Present, got %', d.status; end if;
  if d.is_early_departure then raise exception 'FAIL: should not be early with on duty hours counted'; end if;

  -- W1: full day on duty, checks in 12:00 -> stays On duty, not late, not early
  select id into v_day from public.attendance_days where user_id = 'e0000000-0000-4000-8000-0000000000da' and work_date = w.w1;
  insert into public.attendance_events (attendance_day_id, user_id, event_type, occurred_at) values
    (v_day, 'e0000000-0000-4000-8000-0000000000da', 'check_in',  (w.w1 + time '12:00') at time zone 'Asia/Kolkata'),
    (v_day, 'e0000000-0000-4000-8000-0000000000da', 'check_out', (w.w1 + time '13:00') at time zone 'Asia/Kolkata');
  d := private.recompute_day(v_day);
  if d.status <> 'on_duty' or d.is_late or d.is_early_departure then
    raise exception 'FAIL: full on duty day changed by check-in (status %, late %, early %)', d.status, d.is_late, d.is_early_departure;
  end if;

  -- B on W2 without on duty: 11:10 check-in is still late (no change for normal days)
  insert into public.attendance_days (user_id, work_date, status)
  values ('e0000000-0000-4000-8000-0000000000db', w.w2, 'incomplete') returning id into v_day;
  insert into public.attendance_events (attendance_day_id, user_id, event_type, occurred_at) values
    (v_day, 'e0000000-0000-4000-8000-0000000000db', 'check_in',  (w.w2 + time '11:10') at time zone 'Asia/Kolkata'),
    (v_day, 'e0000000-0000-4000-8000-0000000000db', 'check_out', (w.w2 + time '17:30') at time zone 'Asia/Kolkata');
  d := private.recompute_day(v_day);
  if not d.is_late or d.worked_minutes <> 380 or not d.is_early_departure then
    raise exception 'FAIL: normal day changed (late %, worked %, early %)', d.is_late, d.worked_minutes, d.is_early_departure;
  end if;
end $$;

select set_config('request.jwt.claims', '', true);
select 'ALL ON DUTY CHECKS PASSED' as result;

rollback;
