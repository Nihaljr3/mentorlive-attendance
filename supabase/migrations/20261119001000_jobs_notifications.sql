-- =====================================================================
-- MENTORLIVE Attendance · Step 8: notifications and daily jobs
-- Every job function is SERVER ONLY (service role). The daily cron route
-- calls them, then sends emails / blocks logins / deletes files.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Email log (what was sent, skipped or failed). Admins can read it.
-- ---------------------------------------------------------------------
create table public.email_log (
  id          bigint generated always as identity primary key,
  kind        text not null check (kind ~ '^[a-z_]+$'),
  user_id     uuid,           -- recipient's profile (no FK: rows are removed with the person)
  subject     text not null,
  status      text not null check (status in ('sent', 'skipped', 'failed')),
  error       text,
  created_at  timestamptz not null default now()
);
create index email_log_created_idx on public.email_log (created_at);
alter table public.email_log enable row level security;
create policy "email_log: admin read" on public.email_log for select to authenticated
  using ((select private.is_admin()));
revoke all on public.email_log from anon;
revoke insert, update, delete, truncate, references, trigger on public.email_log from authenticated;

-- ---------------------------------------------------------------------
-- The audit log may be cleaned only by the 1-year purge.
-- ---------------------------------------------------------------------
create or replace function private.block_audit_delete()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(current_setting('app.purge_mode', true), '') <> 'on' then
    raise exception 'Audit log entries cannot be deleted' using errcode = '42501';
  end if;
  return old;
end;
$$;

-- ---------------------------------------------------------------------
-- 1. Escalations: pending requests older than the limit, not yet escalated.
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
end;
$$;

-- ---------------------------------------------------------------------
-- 2. Missed check-outs today (for the evening reminder).
-- ---------------------------------------------------------------------
create or replace function public.job_missing_checkouts()
returns table (user_id uuid, full_name text, contact_email text)
language sql stable security definer
set search_path = ''
as $$
  select p.id, p.full_name, p.contact_email
  from public.attendance_days d
  join public.profiles p on p.id = d.user_id
  where d.work_date = private.today_ist() and d.status = 'incomplete' and p.is_active
$$;

-- ---------------------------------------------------------------------
-- 3. Leavers: deactivate the day after the last working day.
-- ---------------------------------------------------------------------
create or replace function public.job_deactivate_leavers()
returns table (user_id uuid, employee_code text)
language sql security definer
set search_path = ''
as $$
  update public.profiles p set is_active = false
   where p.is_active and p.exit_date is not null and p.exit_date < private.today_ist()
  returning p.id, p.employee_code
$$;

-- ---------------------------------------------------------------------
-- 4. 1-year purge: delete everything about a leaver.
-- Returns the document paths and user ids so the server can also delete
-- the files and the login. Someone still referenced as the approver of
-- another person's request is kept and reported.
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
-- 5. New leave year: create balances and carry-over.
-- Up to N unused days (all paid types together, from last year) are
-- added as extra casual days this year. Safe to run every day.
-- ---------------------------------------------------------------------
create or replace function public.job_year_balances()
returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  v_year   integer := private.leave_year_of(private.today_ist());
  v_max    numeric;
  v_casual uuid;
  r        record;
  v_unused numeric;
  v_n      integer := 0;
begin
  select leave_carry_over_max_days into v_max from public.settings;
  select id into v_casual from public.leave_types where key = 'casual';

  for r in select id from public.profiles where is_active loop
    perform private.ensure_leave_balances(r.id, v_year);

    select coalesce(sum(greatest(
             b.entitled_days + b.carried_over_days
             - coalesce((select sum(q.days) from public.leave_requests q
                         where q.user_id = r.id and q.leave_type_id = b.leave_type_id and q.status = 'approved'
                           and private.leave_year_of(q.start_date) = v_year - 1), 0), 0)), 0)
      into v_unused
      from public.leave_balances b
     where b.user_id = r.id and b.leave_year = v_year - 1;

    update public.leave_balances
       set carried_over_days = least(v_max, v_unused)
     where user_id = r.id and leave_type_id = v_casual and leave_year = v_year
       and carried_over_days is distinct from least(v_max, v_unused);
    if found then v_n := v_n + 1; end if;
  end loop;
  return v_n;
end;
$$;

-- ---------------------------------------------------------------------
-- 6. Leave documents uploaded but never attached (older than 1 day).
-- ---------------------------------------------------------------------
create or replace function public.job_orphan_documents()
returns table (name text)
language sql stable security definer
set search_path = ''
as $$
  select o.name from storage.objects o
  where o.bucket_id = 'leave-documents'
    and o.created_at < now() - interval '1 day'
    and not exists (select 1 from public.leave_requests r where r.document_path = o.name)
$$;

-- ---------------------------------------------------------------------
-- Server only
-- ---------------------------------------------------------------------
revoke execute on function public.job_escalations()        from public, anon, authenticated;
revoke execute on function public.job_missing_checkouts()  from public, anon, authenticated;
revoke execute on function public.job_deactivate_leavers() from public, anon, authenticated;
revoke execute on function public.job_purge_leavers()      from public, anon, authenticated;
revoke execute on function public.job_year_balances()      from public, anon, authenticated;
revoke execute on function public.job_orphan_documents()   from public, anon, authenticated;
grant  execute on function public.job_escalations()        to service_role;
grant  execute on function public.job_missing_checkouts()  to service_role;
grant  execute on function public.job_deactivate_leavers() to service_role;
grant  execute on function public.job_purge_leavers()      to service_role;
grant  execute on function public.job_year_balances()      to service_role;
grant  execute on function public.job_orphan_documents()   to service_role;
