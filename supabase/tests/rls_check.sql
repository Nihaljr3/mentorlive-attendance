-- =====================================================================
-- MENTORLIVE Attendance · Step 2 · RLS and rules check
--
-- SAFE TO RUN: everything happens inside one transaction that is rolled
-- back at the end. No test users or rows are left behind.
--
-- How to run on STAGING: Supabase dashboard > SQL Editor > paste this file > Run.
-- Pass: the last result says "ALL RLS CHECKS PASSED".
-- Fail: the editor shows an error starting with "FAIL:" naming the broken rule.
-- =====================================================================
begin;

-- ---------------------------------------------------------------------
-- Setup (as database owner): one HR admin, two employees
-- ---------------------------------------------------------------------
insert into auth.users (id, aud, role, email) values
  ('a0000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'rls-test-hr@example.invalid'),
  ('e0000000-0000-4000-8000-00000000000a', 'authenticated', 'authenticated', 'rls-test-a@example.invalid'),
  ('e0000000-0000-4000-8000-00000000000b', 'authenticated', 'authenticated', 'rls-test-b@example.invalid');

insert into public.profiles (id, account_type, full_name, employee_code) values
  ('a0000000-0000-4000-8000-000000000001', 'admin',    'Test HR',         null),
  ('e0000000-0000-4000-8000-00000000000a', 'employee', 'Test Employee A', 'MLA-9999'),  -- client value must be ignored
  ('e0000000-0000-4000-8000-00000000000b', 'employee', 'Test Employee B', null);

-- Step 7: balances were created automatically (pro-rated from today). Check, then give
-- the test users a full year so the tests do not depend on the month they run in.
do $$
declare n integer;
begin
  select count(*) into n from public.leave_balances where user_id = 'e0000000-0000-4000-8000-00000000000a';
  if n <> 3 then raise exception 'FAIL: expected 3 balances for a new employee, got %', n; end if;
  if private.entitlement_for(6, make_date(2026, 7, 15), 2026) <> 3 then raise exception 'FAIL: July joiner should get 3 days'; end if;
  if private.entitlement_for(6, make_date(2026, 1, 1), 2026) <> 6 then raise exception 'FAIL: January joiner should get 6 days'; end if;
  if private.entitlement_for(6, make_date(2026, 11, 20), 2026) <> 1 then raise exception 'FAIL: November joiner should get 1 day'; end if;
  if private.entitlement_for(6, make_date(2025, 7, 15), 2026) <> 6 then raise exception 'FAIL: second year should be full'; end if;
end $$;
update public.profiles set join_date = private.today_ist() - 400
 where id in ('a0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-00000000000a', 'e0000000-0000-4000-8000-00000000000b');
update public.leave_balances set entitled_days = 6
 where user_id in ('a0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-00000000000a', 'e0000000-0000-4000-8000-00000000000b');

do $$
declare v_hr text; v_a text; v_b text;
begin
  select employee_code into v_hr from public.profiles where id = 'a0000000-0000-4000-8000-000000000001';
  select employee_code into v_a  from public.profiles where id = 'e0000000-0000-4000-8000-00000000000a';
  select employee_code into v_b  from public.profiles where id = 'e0000000-0000-4000-8000-00000000000b';
  if v_hr !~ '^MLA-[0-9]{4}$' then raise exception 'FAIL: admin code format (%)', v_hr; end if;
  if v_a  !~ '^MLE-[0-9]{4}$' then raise exception 'FAIL: employee code format / client code not ignored (%)', v_a; end if;
  if v_b <= v_a then raise exception 'FAIL: employee codes not increasing (% then %)', v_a, v_b; end if;
end $$;

-- An employee can never be given an admin role.
do $$ begin
  begin
    insert into public.user_roles (user_id, role_id) values ('e0000000-0000-4000-8000-00000000000b', 1);
    raise exception 'FAIL: employee was given admin role';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;
end $$;

insert into public.user_roles (user_id, role_id) values
  ('a0000000-0000-4000-8000-000000000001', 1),
  ('e0000000-0000-4000-8000-00000000000a', 3),
  ('e0000000-0000-4000-8000-00000000000b', 3);

-- A role, once set, cannot be changed.
do $$ begin
  begin
    update public.user_roles set role_id = 2 where user_id = 'e0000000-0000-4000-8000-00000000000a';
    raise exception 'FAIL: role was changed';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;
end $$;

-- Attendance for A and B yesterday, with location.
insert into public.attendance_days (id, user_id, work_date, status, first_check_in_at, last_check_out_at) values
  ('d0000000-0000-4000-8000-00000000000a', 'e0000000-0000-4000-8000-00000000000a', private.today_ist() - 1, 'present', now() - interval '30 hours', now() - interval '22 hours'),
  ('d0000000-0000-4000-8000-00000000000b', 'e0000000-0000-4000-8000-00000000000b', private.today_ist() - 1, 'present', now() - interval '30 hours', now() - interval '22 hours');
insert into public.attendance_events (id, attendance_day_id, user_id, event_type, occurred_at) values
  ('f0000000-0000-4000-8000-00000000000a', 'd0000000-0000-4000-8000-00000000000a', 'e0000000-0000-4000-8000-00000000000a', 'check_in', now() - interval '30 hours'),
  ('f0000000-0000-4000-8000-00000000000b', 'd0000000-0000-4000-8000-00000000000b', 'e0000000-0000-4000-8000-00000000000b', 'check_in', now() - interval '30 hours');
insert into public.attendance_event_locations (event_id, latitude, longitude, accuracy_m, distance_from_office_m) values
  ('f0000000-0000-4000-8000-00000000000a', 11.2415, 76.1768, 10, 5),
  ('f0000000-0000-4000-8000-00000000000b', 11.2415, 76.1768, 10, 5);

-- ---------------------------------------------------------------------
-- As EMPLOYEE A
-- ---------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"e0000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);
set local role authenticated;

do $$
declare n integer; v_days numeric; v_next_monday date := (date_trunc('week', private.today_ist() + 7))::date;
begin
  -- Reads: only own rows
  select count(*) into n from public.profiles;
  if n <> 1 then raise exception 'FAIL: employee sees % profiles (expected 1)', n; end if;

  select count(*) into n from public.user_roles;
  if n <> 1 then raise exception 'FAIL: employee sees % user_roles rows (expected 1)', n; end if;

  select count(*) into n from public.attendance_days;
  if n <> 1 then raise exception 'FAIL: employee sees % attendance days (expected 1)', n; end if;

  select count(*) into n from public.attendance_days where user_id = 'e0000000-0000-4000-8000-00000000000b';
  if n <> 0 then raise exception 'FAIL: employee sees another employee''s attendance'; end if;

  select count(*) into n from public.attendance_events;
  if n <> 1 then raise exception 'FAIL: employee sees % attendance events (expected 1)', n; end if;

  select count(*) into n from public.attendance_event_locations;
  if n <> 0 then raise exception 'FAIL: employee can see location data'; end if;

  select count(*) into n from public.audit_log;
  if n <> 0 then raise exception 'FAIL: employee can see the audit log'; end if;

  select count(*) into n from public.login_lockouts;
  if n <> 0 then raise exception 'FAIL: employee can see login lockouts'; end if;

  -- Writes that must silently affect nothing
  update public.settings set geofence_radius_m = 5000;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: employee changed settings'; end if;

  update public.profiles set full_name = 'Hacked';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: employee changed a profile'; end if;

  update public.attendance_days set status = 'present', is_late = false;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: employee changed attendance'; end if;

  -- Writes that must be refused
  begin
    insert into public.attendance_days (user_id, work_date, status)
    values ('e0000000-0000-4000-8000-00000000000a', private.today_ist(), 'present');
    raise exception 'FAIL: employee wrote attendance directly';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;

  begin
    insert into public.holidays (holiday_date, name) values (private.today_ist() + 30, 'Fake');
    raise exception 'FAIL: employee added a holiday';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;

  begin
    insert into public.leave_balances (user_id, leave_type_id, leave_year, entitled_days)
    select 'e0000000-0000-4000-8000-00000000000a', id, 2026, 99 from public.leave_types where key = 'sick';
    raise exception 'FAIL: employee set their own leave balance';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;

  -- Leave: valid request for next Monday
  insert into public.leave_requests (leave_type_id, start_date, end_date, reason, days)
  select id, v_next_monday, v_next_monday, 'RLS test', 99 from public.leave_types where key = 'casual'
  returning days into v_days;
  if v_days <> 1 then  -- one working day, whatever the client sent
    raise exception 'FAIL: leave days not calculated by the database (got %)', v_days;
  end if;

  begin
    insert into public.leave_requests (leave_type_id, start_date, end_date, reason)
    select id, private.today_ist() - 1, private.today_ist() - 1, 'past' from public.leave_types where key = 'casual';
    raise exception 'FAIL: past-date leave was accepted';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;

  begin
    insert into public.leave_requests (user_id, leave_type_id, start_date, end_date, reason)
    select 'e0000000-0000-4000-8000-00000000000b', id, v_next_monday, v_next_monday, 'for B' from public.leave_types where key = 'casual';
    raise exception 'FAIL: employee requested leave for someone else';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;

  begin
    insert into public.leave_requests (leave_type_id, start_date, end_date, reason, status)
    select id, v_next_monday, v_next_monday, 'pre-approved', 'approved' from public.leave_types where key = 'casual';
    raise exception 'FAIL: employee submitted an already-approved request';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;

  begin
    insert into public.leave_requests (leave_type_id, start_date, end_date, reason)
    select id, v_next_monday, v_next_monday, '   ' from public.leave_types where key = 'casual';
    raise exception 'FAIL: leave without a reason was accepted';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;

  update public.leave_requests set status = 'approved';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: employee approved their own leave'; end if;

  delete from public.leave_requests;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: employee deleted a leave request'; end if;

  -- Corrections: today is inside the window, 10 days ago is not
  insert into public.correction_requests (work_date, requested_check_out_at, reason)
  values (private.today_ist(), (private.today_ist()::text || ' 17:00')::timestamp at time zone 'Asia/Kolkata', 'Forgot to check out');

  begin
    insert into public.correction_requests (work_date, requested_check_out_at, reason)
    values (private.today_ist() - 10, ((private.today_ist() - 10)::text || ' 17:00')::timestamp at time zone 'Asia/Kolkata', 'late');
    raise exception 'FAIL: correction outside the window was accepted';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;

  -- Balance view works and shows only own rows
  select count(*) into n from public.leave_balance_summary where user_id <> 'e0000000-0000-4000-8000-00000000000a';
  if n <> 0 then raise exception 'FAIL: balance view shows other employees'; end if;
end $$;

reset role;

-- ---------------------------------------------------------------------
-- As an ANONYMOUS visitor (not signed in)
-- ---------------------------------------------------------------------
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
do $$ begin
  begin
    perform 1 from public.profiles limit 1;
    raise exception 'FAIL: anonymous visitor can read profiles';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;
  begin
    perform 1 from public.settings limit 1;
    raise exception 'FAIL: anonymous visitor can read settings';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;
end $$;
reset role;

-- ---------------------------------------------------------------------
-- As HR ADMIN
-- ---------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
set local role authenticated;

do $$
declare n integer; v_by uuid; v_own uuid; v_next_monday date := (date_trunc('week', private.today_ist() + 7))::date;
begin
  select count(*) into n from public.profiles where id::text like 'e0000000%' or id::text like 'a0000000%';
  if n <> 3 then raise exception 'FAIL: admin sees % test profiles (expected 3)', n; end if;

  select count(*) into n from public.attendance_event_locations where event_id::text like 'f0000000%';
  if n <> 2 then raise exception 'FAIL: admin cannot see location data'; end if;

  select count(*) into n from public.audit_log where record_id like 'e0000000%' or record_id like 'd0000000%';
  if n = 0 then raise exception 'FAIL: changes were not written to the audit log'; end if;

  -- Approve employee A's leave: decided_by comes from the session
  update public.leave_requests set status = 'approved', decided_by = 'e0000000-0000-4000-8000-00000000000b'
  where user_id = 'e0000000-0000-4000-8000-00000000000a';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL: admin could not approve leave (% rows)', n; end if;
  select decided_by into v_by from public.leave_requests where user_id = 'e0000000-0000-4000-8000-00000000000a';
  if v_by <> 'a0000000-0000-4000-8000-000000000001' then raise exception 'FAIL: decided_by not taken from session'; end if;

  -- A decided request cannot be changed again
  begin
    update public.leave_requests set status = 'rejected' where user_id = 'e0000000-0000-4000-8000-00000000000a';
    raise exception 'FAIL: decided request was changed';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;

  -- Admin cannot change anything but the decision
  begin
    update public.correction_requests set status = 'approved', reason = 'edited'
    where user_id = 'e0000000-0000-4000-8000-00000000000a';
    raise exception 'FAIL: admin edited the request itself';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;

  -- No one can approve their own leave
  insert into public.leave_requests (leave_type_id, start_date, end_date, reason)
  select id, v_next_monday, v_next_monday, 'HR own leave' from public.leave_types where key = 'casual'
  returning id into v_own;
  update public.leave_requests set status = 'approved' where id = v_own;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: admin approved their own leave'; end if;

  -- Codes are locked
  begin
    update public.profiles set employee_code = 'MLE-0500' where id = 'e0000000-0000-4000-8000-00000000000a';
    raise exception 'FAIL: employee code was changed';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;

  -- Admin can edit settings
  update public.settings set geofence_radius_m = 80;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL: admin could not update settings'; end if;

  -- Admin cannot delete attendance or rewrite the audit log
  delete from public.attendance_days where user_id = 'e0000000-0000-4000-8000-00000000000a';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: admin deleted attendance'; end if;

  update public.audit_log set new_data = null;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: admin changed the audit log'; end if;
end $$;

reset role;
select set_config('request.jwt.claims', '', true);

-- ---------------------------------------------------------------------
-- Even the database owner / server cannot delete attendance or edit audit
-- ---------------------------------------------------------------------
do $$ begin
  begin
    delete from public.attendance_days where id = 'd0000000-0000-4000-8000-00000000000a';
    raise exception 'FAIL: attendance row was deleted';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;
  begin
    update public.attendance_events set occurred_at = now() where id = 'f0000000-0000-4000-8000-00000000000a';
    raise exception 'FAIL: check-in time was edited';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;
  begin
    delete from public.audit_log where true;
    raise exception 'FAIL: audit log was deleted';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;
  begin
    update public.audit_log set actor_id = null where true;
    raise exception 'FAIL: audit log was edited';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;
end $$;

-- ---------------------------------------------------------------------
-- Step 3: login functions are server-only
-- ---------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"e0000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);
set local role authenticated;
do $$ begin
  begin
    perform public.login_clear_failures('MLE-0001');
    raise exception 'FAIL: signed-in user can call login functions';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;
  begin
    perform * from public.setup_token_lookup(repeat('a', 64));
    raise exception 'FAIL: signed-in user can look up setup links';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;
  begin
    perform public.provision_profile(gen_random_uuid(), 'admin', 'Sneaky');
    raise exception 'FAIL: signed-in user can create profiles';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;
  if exists (select 1 from public.setup_tokens) then
    raise exception 'FAIL: employee can see setup tokens';
  end if;
end $$;
reset role;
select set_config('request.jwt.claims', '', true);

-- Lockout: 4 failures = not locked, 5th = locked, success clears it.
do $$
declare v timestamptz; i integer;
begin
  for i in 1..4 loop
    v := public.login_register_failure('mle-9990');
    if v is not null then raise exception 'FAIL: locked after only % failures', i; end if;
  end loop;
  v := public.login_register_failure('MLE-9990');
  if v is null or v < now() + interval '29 minutes' then raise exception 'FAIL: not locked for 30 minutes after 5 failures'; end if;
  if public.login_lock_status('MLE-9990') is null then raise exception 'FAIL: lock status not reported'; end if;
  perform public.login_clear_failures('MLE-9990');
  if public.login_lock_status('MLE-9990') is not null then raise exception 'FAIL: lock not cleared'; end if;
end $$;

-- Setup links: single use, newer link cancels older one.
do $$
declare v_old text := repeat('1', 64); v_new text := repeat('2', 64); v_user uuid;
begin
  perform public.setup_token_issue('e0000000-0000-4000-8000-00000000000a', v_old, null);
  perform public.setup_token_issue('e0000000-0000-4000-8000-00000000000a', v_new, null);
  if exists (select 1 from public.setup_token_lookup(v_old)) then raise exception 'FAIL: older setup link still works'; end if;
  if not exists (select 1 from public.setup_token_lookup(v_new)) then raise exception 'FAIL: new setup link not found'; end if;
  v_user := public.setup_token_consume(v_new);
  if v_user is distinct from 'e0000000-0000-4000-8000-00000000000a' then raise exception 'FAIL: setup link not consumed'; end if;
  if public.setup_token_consume(v_new) is not null then raise exception 'FAIL: setup link worked twice'; end if;
end $$;

-- Provisioning assigns the right code type.
insert into auth.users (id, aud, role, email) values
  ('c0000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'rls-test-c@example.invalid');
do $$
declare v_code text;
begin
  v_code := public.provision_profile('c0000000-0000-4000-8000-000000000001', 'backup_admin', 'Test Founder',
                                     p_actor => 'a0000000-0000-4000-8000-000000000001');
  if v_code !~ '^MLA-[0-9]{4}$' then raise exception 'FAIL: backup admin got code %', v_code; end if;
  if not exists (select 1 from public.audit_log
                 where table_name = 'profiles' and record_id = 'c0000000-0000-4000-8000-000000000001'
                   and actor_id = 'a0000000-0000-4000-8000-000000000001') then
    raise exception 'FAIL: audit log did not record the admin who created the profile';
  end if;
end $$;

-- Step 4: radius limit and leaver admin rules.
do $$ begin
  begin
    update public.settings set geofence_radius_m = 600;
    raise exception 'FAIL: radius above 500 m accepted';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;
end $$;
update public.profiles set exit_date = private.today_ist() - 1, join_date = private.today_ist() - 30
 where id = 'c0000000-0000-4000-8000-000000000001';
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
set local role authenticated;
do $$ begin
  if (select count(*) from public.profiles) > 1 then
    raise exception 'FAIL: admin past their last day still sees everyone';
  end if;
end $$;
reset role;
select set_config('request.jwt.claims', '', true);

-- ---------------------------------------------------------------------
-- Step 5: check-in / check-out rules (fixed times next week, IST)
-- ---------------------------------------------------------------------
do $$
declare
  a      uuid := 'e0000000-0000-4000-8000-00000000000a';
  b      uuid := 'e0000000-0000-4000-8000-00000000000b';
  hr     uuid := 'a0000000-0000-4000-8000-000000000001';
  mon    date := (date_trunc('week', private.today_ist() + 14))::date;  -- Monday after next (next Monday has test leave)
  lat    double precision;
  lng    double precision;
  r      jsonb;
  d      public.attendance_days;
  n      integer;
  function_at text;
begin
  select office_latitude, office_longitude into lat, lng from public.settings;
  delete from public.holidays where holiday_date between mon and mon + 6;  -- rolled back at the end

  -- before opening time
  r := private.attendance_punch_at(a, 'check_in', lat, lng, 10, (mon::text || ' 09:20')::timestamp at time zone 'Asia/Kolkata');
  if r->>'error' is distinct from 'too_early' then raise exception 'FAIL: check-in before 9:30 not blocked (%)', r; end if;

  -- too far away (~1.1 km north)
  r := private.attendance_punch_at(a, 'check_in', lat + 0.01, lng, 10, (mon::text || ' 09:35')::timestamp at time zone 'Asia/Kolkata');
  if r->>'error' is distinct from 'outside' then raise exception 'FAIL: check-in outside the radius accepted (%)', r; end if;

  -- weak GPS
  r := private.attendance_punch_at(a, 'check_in', lat, lng, 150, (mon::text || ' 09:35')::timestamp at time zone 'Asia/Kolkata');
  if r->>'error' is distinct from 'weak_gps' then raise exception 'FAIL: weak GPS accepted (%)', r; end if;

  -- check-out before check-in
  r := private.attendance_punch_at(a, 'check_out', lat, lng, 10, (mon::text || ' 09:36')::timestamp at time zone 'Asia/Kolkata');
  if r->>'error' is distinct from 'not_checked_in' then raise exception 'FAIL: check-out without check-in accepted (%)', r; end if;

  -- on time
  r := private.attendance_punch_at(a, 'check_in', lat + 0.0003, lng, 15, (mon::text || ' 09:35')::timestamp at time zone 'Asia/Kolkata');
  if not (r->>'ok')::boolean or (r->>'is_late')::boolean then raise exception 'FAIL: on-time check-in (%)', r; end if;

  r := private.attendance_punch_at(a, 'check_in', lat, lng, 10, (mon::text || ' 09:50')::timestamp at time zone 'Asia/Kolkata');
  if r->>'error' is distinct from 'already_checked_in' then raise exception 'FAIL: double check-in accepted (%)', r; end if;

  -- out 12:00, back 12:30, out 17:30 => 145 + 300 = 445 min (< 450 required => early)
  r := private.attendance_punch_at(a, 'check_out', lat, lng, 10, (mon::text || ' 12:00')::timestamp at time zone 'Asia/Kolkata');
  if (r->>'worked_minutes')::int <> 145 then raise exception 'FAIL: worked minutes after first pair (%)', r; end if;
  r := private.attendance_punch_at(a, 'check_in', lat, lng, 10, (mon::text || ' 12:30')::timestamp at time zone 'Asia/Kolkata');
  if r->>'status' <> 'incomplete' or (r->>'is_late')::boolean then raise exception 'FAIL: re-check-in (%)', r; end if;
  r := private.attendance_punch_at(a, 'check_out', lat, lng, 10, (mon::text || ' 17:30')::timestamp at time zone 'Asia/Kolkata');
  if (r->>'worked_minutes')::int <> 445 or r->>'status' <> 'present' or not (r->>'is_early_departure')::boolean then
    raise exception 'FAIL: day totals (%)', r;
  end if;

  select * into d from public.attendance_days where user_id = a and work_date = mon;
  if d.first_check_in_at <> (mon::text || ' 09:35')::timestamp at time zone 'Asia/Kolkata'
     or d.last_check_out_at <> (mon::text || ' 17:30')::timestamp at time zone 'Asia/Kolkata' then
    raise exception 'FAIL: first/last times not kept';
  end if;
  select count(*) into n from public.attendance_event_locations l join public.attendance_events e on e.id = l.event_id
   where e.attendance_day_id = d.id;
  if n <> 4 then raise exception 'FAIL: expected 4 stored locations, got %', n; end if;

  -- grace minute: 9:40:59 on time, 9:41:00 late
  r := private.attendance_punch_at(hr, 'check_in', lat, lng, 10, (mon::text || ' 09:40:59')::timestamp at time zone 'Asia/Kolkata');
  if (r->>'is_late')::boolean then raise exception 'FAIL: 9:40:59 counted late'; end if;
  r := private.attendance_punch_at(b, 'check_in', lat, lng, 10, (mon::text || ' 09:41')::timestamp at time zone 'Asia/Kolkata');
  if not (r->>'is_late')::boolean then raise exception 'FAIL: 9:41 not counted late'; end if;
  r := private.attendance_punch_at(b, 'check_out', lat, lng, 10, (mon::text || ' 17:30')::timestamp at time zone 'Asia/Kolkata');
  if r->>'status' <> 'late' or (r->>'is_early_departure')::boolean then raise exception 'FAIL: late full day (%)', r; end if;

  -- weekly off and holiday
  r := private.attendance_punch_at(a, 'check_in', lat, lng, 10, ((mon + 6)::text || ' 10:00')::timestamp at time zone 'Asia/Kolkata');
  if r->>'error' is distinct from 'weekly_off' then raise exception 'FAIL: Sunday check-in accepted (%)', r; end if;
  insert into public.holidays (holiday_date, name) values (mon + 1, 'Test holiday');
  r := private.attendance_punch_at(a, 'check_in', lat, lng, 10, ((mon + 1)::text || ' 10:00')::timestamp at time zone 'Asia/Kolkata');
  if r->>'error' is distinct from 'holiday' then raise exception 'FAIL: holiday check-in accepted (%)', r; end if;
end $$;

-- Users can call the app function, but never the inner one with a chosen user/time.
select set_config('request.jwt.claims', '{"sub":"e0000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);
set local role authenticated;
do $$
declare r jsonb;
begin
  r := public.attendance_punch('bad', 0, 0, 0);
  if r->>'error' is distinct from 'invalid_request' then raise exception 'FAIL: app punch function not callable (%)', r; end if;
  begin
    perform private.attendance_punch_at('e0000000-0000-4000-8000-00000000000b', 'check_in', 0, 0, 0, now());
    raise exception 'FAIL: user can punch for someone else / at a chosen time';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;
end $$;
reset role;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
do $$ begin
  begin
    perform public.attendance_punch('check_in', 0, 0, 0);
    raise exception 'FAIL: anonymous visitor can punch';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;
end $$;
reset role;
select set_config('request.jwt.claims', '', true);

-- ---------------------------------------------------------------------
-- Step 6: dashboard and absences
-- ---------------------------------------------------------------------
update public.profiles set join_date = private.today_ist() - 20
 where id in ('e0000000-0000-4000-8000-00000000000b', 'a0000000-0000-4000-8000-000000000001');
delete from public.holidays where holiday_date between private.today_ist() - 20 and private.today_ist();

select set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
set local role authenticated;
do $$
declare
  b    uuid := 'e0000000-0000-4000-8000-00000000000b';
  hr   uuid := 'a0000000-0000-4000-8000-000000000001';
  past date := private.today_ist() - 2;
  n    integer;
begin
  while not private.is_working_day(past) or past = private.today_ist() - 1 loop past := past - 1; end loop;

  if not exists (select 1 from public.admin_needs_action() where user_id = b and work_date = past and status = 'pending') then
    raise exception 'FAIL: pending day not listed in needs action';
  end if;
  select count(*) into n from public.admin_day_overview(private.today_ist());
  if n < 2 then raise exception 'FAIL: day overview missing people'; end if;

  if public.admin_set_absent(b, past, true) <> 'absent' then raise exception 'FAIL: mark absent'; end if;
  if not exists (select 1 from public.attendance_days where user_id = b and work_date = past
                 and status = 'absent' and absence_confirmed_by = hr) then
    raise exception 'FAIL: absence not recorded with the admin';
  end if;
  begin
    perform public.admin_set_absent(b, past, true);
    raise exception 'FAIL: marked absent twice';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;
  if public.admin_set_absent(b, past, false) <> 'pending' then raise exception 'FAIL: undo absent'; end if;

  begin
    perform public.admin_set_absent(b, private.today_ist(), true);
    raise exception 'FAIL: today marked absent';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;
  begin
    perform public.admin_set_absent(hr, past, true);
    raise exception 'FAIL: admin marked own day absent';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;
end $$;
reset role;

select set_config('request.jwt.claims', '{"sub":"e0000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);
set local role authenticated;
do $$ begin
  begin
    perform * from public.admin_day_overview(private.today_ist());
    raise exception 'FAIL: employee can see the day overview';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;
  begin
    perform public.admin_set_absent('e0000000-0000-4000-8000-00000000000b', private.today_ist() - 3, true);
    raise exception 'FAIL: employee can mark absences';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;
end $$;
reset role;
select set_config('request.jwt.claims', '', true);

-- ---------------------------------------------------------------------
-- Step 7: leave and corrections
-- ---------------------------------------------------------------------
-- dates three weeks out (no other test data there)
delete from public.holidays where holiday_date between private.today_ist() + 14 and private.today_ist() + 35;

select set_config('request.jwt.claims', '{"sub":"e0000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);
set local role authenticated;
do $$
declare
  l       date := (date_trunc('week', private.today_ist() + 21))::date;  -- Monday in 3 weeks
  sick    uuid := (select id from public.leave_types where key = 'sick');
  pers    uuid := (select id from public.leave_types where key = 'personal');
  unpaid  uuid := (select id from public.leave_types where key = 'unpaid');
  next_mon date := (date_trunc('week', private.today_ist() + 7))::date;
  v_id    uuid;
begin
  -- half day needs a session
  begin
    insert into public.leave_requests (leave_type_id, start_date, end_date, is_half_day, reason)
    values (sick, l, l, true, 'x');
    raise exception 'FAIL: half day without morning/afternoon accepted';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;
  -- overlaps the approved casual leave from earlier in this test
  begin
    insert into public.leave_requests (leave_type_id, start_date, end_date, reason)
    values (sick, next_mon, next_mon, 'overlap');
    raise exception 'FAIL: overlapping leave accepted';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;
  -- more than the balance (6 sick days)
  begin
    insert into public.leave_requests (leave_type_id, start_date, end_date, reason)
    values (sick, l, l + 7, 'too long');  -- 7 working days
    raise exception 'FAIL: leave beyond the balance accepted';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;
  -- unpaid is allowed regardless of balance
  insert into public.leave_requests (leave_type_id, start_date, end_date, reason)
  values (unpaid, l + 14, l + 21, 'unpaid ok') returning id into v_id;
  -- cancel own pending request
  perform public.cancel_my_request('leave', v_id);
  if (select status from public.leave_requests where id = v_id) <> 'cancelled' then
    raise exception 'FAIL: employee could not cancel own pending request';
  end if;
  begin
    perform public.cancel_my_request('leave', v_id);
    raise exception 'FAIL: cancelled twice';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;
  -- a full-day personal leave on l, to be approved below
  insert into public.leave_requests (leave_type_id, start_date, end_date, reason) values (pers, l, l, 'personal day');
end $$;
reset role;

-- B: morning half-day on l + 1
select set_config('request.jwt.claims', '{"sub":"e0000000-0000-4000-8000-00000000000b","role":"authenticated"}', true);
set local role authenticated;
insert into public.leave_requests (leave_type_id, start_date, end_date, is_half_day, half_day_session, reason)
select id, (date_trunc('week', private.today_ist() + 21))::date + 1, (date_trunc('week', private.today_ist() + 21))::date + 1,
       true, 'morning', 'doctor'
from public.leave_types where key = 'casual';
do $$ begin
  if (select days from public.leave_requests where user_id = 'e0000000-0000-4000-8000-00000000000b' and is_half_day) <> 0.5 then
    raise exception 'FAIL: half day is not 0.5 days';
  end if;
  begin
    perform public.cancel_my_request('leave', (select id from public.leave_requests where user_id = 'e0000000-0000-4000-8000-00000000000a' and status = 'pending' limit 1));
    raise exception 'FAIL: cancelled someone else''s request';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;
end $$;
reset role;

-- HR approves both and sees them in the pending list first
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
set local role authenticated;
do $$
declare
  l date := (date_trunc('week', private.today_ist() + 21))::date;
  n integer;
begin
  select count(*) into n from public.admin_pending_requests() where kind = 'leave' and start_date in (l, l + 1);
  if n <> 2 then raise exception 'FAIL: pending list shows % of 2 requests', n; end if;
  update public.leave_requests set status = 'approved'
   where status = 'pending' and start_date in (l, l + 1);
  get diagnostics n = row_count;
  if n <> 2 then raise exception 'FAIL: admin approved % of 2', n; end if;
end $$;
reset role;
select set_config('request.jwt.claims', '', true);

do $$
declare
  a   uuid := 'e0000000-0000-4000-8000-00000000000a';
  b   uuid := 'e0000000-0000-4000-8000-00000000000b';
  l   date := (date_trunc('week', private.today_ist() + 21))::date;
  mon date := (date_trunc('week', private.today_ist() + 14))::date;
  lat double precision; lng double precision;
  r   jsonb;
  d   public.attendance_days;
  v_c uuid;
begin
  select office_latitude, office_longitude into lat, lng from public.settings;

  -- full-day leave => On leave, check-in blocked
  if (select status from public.attendance_days where user_id = a and work_date = l) <> 'on_leave' then
    raise exception 'FAIL: approved leave did not mark the day On leave';
  end if;
  r := private.attendance_punch_at(a, 'check_in', lat, lng, 10, (l::text || ' 09:35')::timestamp at time zone 'Asia/Kolkata');
  if r->>'error' is distinct from 'on_leave' then raise exception 'FAIL: check-in on leave day accepted (%)', r; end if;

  -- morning half-day: 13:30 is not late; 13:30-17:30 = 240 min >= 225 required => not early
  r := private.attendance_punch_at(b, 'check_in', lat, lng, 10, ((l + 1)::text || ' 13:30')::timestamp at time zone 'Asia/Kolkata');
  if (r->>'is_late')::boolean then raise exception 'FAIL: half-day check-in counted late (%)', r; end if;
  r := private.attendance_punch_at(b, 'check_out', lat, lng, 10, ((l + 1)::text || ' 17:30')::timestamp at time zone 'Asia/Kolkata');
  if (r->>'is_early_departure')::boolean or r->>'status' <> 'present' then raise exception 'FAIL: half-day totals (%)', r; end if;

  -- balance: personal used 1 of 6
  if private.leave_remaining(a, (select id from public.leave_types where key = 'personal'), private.leave_year_of(l)) <> 5 then
    raise exception 'FAIL: personal balance not reduced';
  end if;

  -- correction on B's late day (from the step 5 tests): add a 09:30 check-in => no longer late
  alter table public.correction_requests disable trigger correction_requests_before_insert;  -- allow a future test date
  insert into public.correction_requests (user_id, work_date, requested_check_in_at, reason)
  values (b, mon, (mon::text || ' 09:30')::timestamp at time zone 'Asia/Kolkata', 'Phone died at the door')
  returning id into v_c;
  alter table public.correction_requests enable trigger correction_requests_before_insert;
  begin
    insert into public.correction_requests (user_id, work_date, requested_check_out_at, reason)
    values (b, mon, (mon::text || ' 18:00')::timestamp at time zone 'Asia/Kolkata', 'second');
    raise exception 'FAIL: second pending correction for the same date accepted';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;
end $$;

select set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
set local role authenticated;
update public.correction_requests set status = 'approved'
 where user_id = 'e0000000-0000-4000-8000-00000000000b' and status = 'pending';
reset role;
select set_config('request.jwt.claims', '', true);
do $$
declare
  mon date := (date_trunc('week', private.today_ist() + 14))::date;
  d   public.attendance_days;
begin
  select * into d from public.attendance_days where user_id = 'e0000000-0000-4000-8000-00000000000b' and work_date = mon;
  if d.is_late or d.status <> 'present' or d.worked_minutes <> 480 then
    raise exception 'FAIL: correction not applied (status %, late %, worked %)', d.status, d.is_late, d.worked_minutes;
  end if;
  if not exists (select 1 from public.attendance_events where attendance_day_id = d.id and source = 'correction') then
    raise exception 'FAIL: correction event not marked as correction';
  end if;
  if (select count(*) from public.attendance_events where attendance_day_id = d.id and source = 'device') <> 2 then
    raise exception 'FAIL: device records were changed by the correction';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Step 8: daily jobs
-- ---------------------------------------------------------------------
-- jobs are server-only
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
set local role authenticated;
do $$ begin
  begin
    perform * from public.job_purge_leavers();
    raise exception 'FAIL: admin can run the purge job directly';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;
end $$;
reset role;
select set_config('request.jwt.claims', '', true);

-- escalation: a request sent 10 days ago
insert into public.leave_requests (user_id, leave_type_id, start_date, end_date, reason, created_at)
select 'e0000000-0000-4000-8000-00000000000b', id,
       (date_trunc('week', private.today_ist() + 28))::date, (date_trunc('week', private.today_ist() + 28))::date,
       'old request', now() - interval '10 days'
from public.leave_types where key = 'sick';
do $$
declare n integer;
begin
  select count(*) into n from public.job_escalations() where user_id = 'e0000000-0000-4000-8000-00000000000b' and kind = 'leave';
  if n <> 1 then raise exception 'FAIL: old request not escalated (% rows)', n; end if;
  select count(*) into n from public.job_escalations() where user_id = 'e0000000-0000-4000-8000-00000000000b';
  if n <> 0 then raise exception 'FAIL: request escalated twice'; end if;
end $$;

-- leaver D (left 500 days ago) with some records => deactivated, then purged
insert into auth.users (id, aud, role, email) values
  ('d0000000-0000-4000-8000-0000000000dd', 'authenticated', 'authenticated', 'rls-test-d@example.invalid');
select public.provision_profile('d0000000-0000-4000-8000-0000000000dd', 'employee', 'Test Leaver');
update public.profiles set join_date = private.today_ist() - 800, exit_date = private.today_ist() - 500
 where id = 'd0000000-0000-4000-8000-0000000000dd';
insert into public.attendance_days (id, user_id, work_date, status, first_check_in_at)
values ('d0000000-0000-4000-8000-00000000d001', 'd0000000-0000-4000-8000-0000000000dd', private.today_ist() - 600, 'incomplete', now() - interval '600 days');
insert into public.attendance_events (id, attendance_day_id, user_id, event_type, occurred_at)
values ('d0000000-0000-4000-8000-00000000e001', 'd0000000-0000-4000-8000-00000000d001', 'd0000000-0000-4000-8000-0000000000dd', 'check_in', now() - interval '600 days');
insert into public.attendance_event_locations (event_id, latitude, longitude, accuracy_m, distance_from_office_m)
values ('d0000000-0000-4000-8000-00000000e001', 11.24, 76.17, 10, 5);

do $$
declare
  d uuid := 'd0000000-0000-4000-8000-0000000000dd';
  n integer;
begin
  if not exists (select 1 from public.job_deactivate_leavers() where user_id = d) then
    raise exception 'FAIL: leaver not deactivated';
  end if;
  if exists (select 1 from public.job_deactivate_leavers() where user_id = d) then
    raise exception 'FAIL: leaver deactivated twice';
  end if;

  if not exists (select 1 from public.job_purge_leavers() where user_id = d and outcome = 'purged') then
    raise exception 'FAIL: leaver past retention not purged';
  end if;
  if exists (select 1 from public.profiles where id = d) then raise exception 'FAIL: profile still there'; end if;
  if exists (select 1 from public.attendance_days where user_id = d) then raise exception 'FAIL: attendance still there'; end if;
  if exists (select 1 from public.attendance_event_locations where event_id = 'd0000000-0000-4000-8000-00000000e001') then
    raise exception 'FAIL: location still there';
  end if;
  select count(*) into n from public.audit_log
   where record_id like 'd0000000-0000-4000-8000-0000000000dd%' or new_data->>'user_id' = d::text or old_data->>'user_id' = d::text
      or record_id = 'd0000000-0000-4000-8000-00000000e001';
  if n <> 0 then raise exception 'FAIL: % audit entries about the leaver remain', n; end if;

  -- the purge does not touch people still employed
  if not exists (select 1 from public.profiles where id = 'e0000000-0000-4000-8000-00000000000a') then
    raise exception 'FAIL: purge removed an active employee';
  end if;
end $$;

-- audit log still cannot be deleted outside the purge
select set_config('app.purge_mode', '', true);
do $$ begin
  begin
    delete from public.audit_log where true;
    raise exception 'FAIL: audit log deletable outside the purge';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;
end $$;

-- carry-over: A has last year's full 18 unused => 3 extra casual days this year
select private.ensure_leave_balances('e0000000-0000-4000-8000-00000000000a', private.leave_year_of(private.today_ist()) - 1);
update public.leave_balances set entitled_days = 6
 where user_id = 'e0000000-0000-4000-8000-00000000000a' and leave_year = private.leave_year_of(private.today_ist()) - 1;
do $$
declare v numeric;
begin
  perform public.job_year_balances();
  select carried_over_days into v from public.leave_balances b join public.leave_types t on t.id = b.leave_type_id
   where b.user_id = 'e0000000-0000-4000-8000-00000000000a' and t.key = 'casual'
     and b.leave_year = private.leave_year_of(private.today_ist());
  if v <> 3 then raise exception 'FAIL: carry-over should be 3, got %', v; end if;
  perform public.job_year_balances();  -- safe to run again
  select carried_over_days into v from public.leave_balances b join public.leave_types t on t.id = b.leave_type_id
   where b.user_id = 'e0000000-0000-4000-8000-00000000000a' and t.key = 'casual'
     and b.leave_year = private.leave_year_of(private.today_ist());
  if v <> 3 then raise exception 'FAIL: carry-over changed on a second run (%)', v; end if;
end $$;

-- ---------------------------------------------------------------------
-- Step 9: report data is admin-only and range-limited
-- ---------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
set local role authenticated;
do $$
declare n integer;
begin
  select count(*) into n from public.admin_report_days(private.today_ist() - 6, private.today_ist() + 30)
   where user_id = 'e0000000-0000-4000-8000-00000000000a';
  if n <> 7 then raise exception 'FAIL: report should have 7 days for A (future cut off), got %', n; end if;
  begin
    perform * from public.admin_report_days(private.today_ist() - 400, private.today_ist());
    raise exception 'FAIL: report range over 1 year accepted';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;
end $$;
reset role;
select set_config('request.jwt.claims', '{"sub":"e0000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);
set local role authenticated;
do $$ begin
  begin
    perform * from public.admin_report_days(private.today_ist() - 6, private.today_ist());
    raise exception 'FAIL: employee can read reports';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
  end;
end $$;
reset role;
select set_config('request.jwt.claims', '', true);

select 'ALL RLS CHECKS PASSED' as result;

rollback;
