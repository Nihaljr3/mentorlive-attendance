-- =====================================================================
-- MENTORLIVE Attendance · Step 4: admin management
--   * geofence radius limited to 10-500 m (decided in step 4)
--   * audit log records the acting admin even for server-side writes
--   * an admin past their last working day is no longer treated as admin
-- =====================================================================

-- ---------------------------------------------------------------------
-- Settings limits
-- ---------------------------------------------------------------------
alter table public.settings drop constraint if exists settings_geofence_radius_m_check;
alter table public.settings add constraint settings_geofence_radius_m_check
  check (geofence_radius_m between 10 and 500);

alter table public.settings drop constraint if exists settings_gps_max_accuracy_m_check;
alter table public.settings add constraint settings_gps_max_accuracy_m_check
  check (gps_max_accuracy_m is null or gps_max_accuracy_m between 5 and 1000);

alter table public.settings drop constraint if exists settings_document_max_mb_check;
alter table public.settings add constraint settings_document_max_mb_check
  check (document_max_mb is null or document_max_mb between 1 and 20);

alter table public.settings add constraint settings_ranges_sane check (
  required_work_minutes between 60 and 720
  and lates_per_half_day_deduction between 1 and 10
  and leave_carry_over_max_days between 0 and 18
  and correction_window_working_days between 0 and 10
  and escalation_after_working_days between 1 and 10
  and setup_link_expiry_hours between 1 and 168
  and lockout_max_attempts between 3 and 10
  and (lockout_duration_minutes is null or lockout_duration_minutes between 1 and 1440)
  and cardinality(working_weekdays) between 1 and 7
);

-- ---------------------------------------------------------------------
-- Audit: who made the change.
-- Signed-in users: from the session. Server-side writes on an admin's
-- behalf: the server functions below set app.actor_id for that call.
-- ---------------------------------------------------------------------
create or replace function private.audit_row()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_old   jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_new   jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  v_row   jsonb := coalesce(v_new, v_old);
  v_id    text;
  v_actor uuid  := coalesce((select auth.uid()), nullif(current_setting('app.actor_id', true), '')::uuid);
begin
  if tg_op = 'UPDATE' and v_old = v_new then
    return null;
  end if;

  v_id := case tg_table_name
            when 'leave_balances' then
              (v_row->>'user_id') || ':' || (v_row->>'leave_type_id') || ':' || (v_row->>'leave_year')
            else coalesce(v_row->>'id', v_row->>'event_id', v_row->>'user_id')
          end;

  insert into public.audit_log (table_name, record_id, action, actor_id, old_data, new_data)
  values (tg_table_name, v_id, tg_op, v_actor, v_old, v_new);

  return null;
end;
$$;

-- ---------------------------------------------------------------------
-- Admin = admin role, active, and not past the last working day (IST).
-- ---------------------------------------------------------------------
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
      and (p.exit_date is null or p.exit_date >= private.today_ist())
  )
$$;

-- ---------------------------------------------------------------------
-- provision_profile: now records the acting admin.
-- ---------------------------------------------------------------------
drop function if exists public.provision_profile(uuid, text, text, text, uuid, text, date);

create function public.provision_profile(
  p_user_id       uuid,
  p_role_key      text,
  p_full_name     text,
  p_contact_email text default null,
  p_department_id uuid default null,
  p_designation   text default null,
  p_join_date     date default null,
  p_phone         text default null,
  p_actor         uuid default null
)
returns text
language plpgsql security definer
set search_path = ''
as $$
declare
  v_role_id    smallint;
  v_role_admin boolean;
  v_code       text;
begin
  perform set_config('app.actor_id', coalesce(p_actor::text, ''), true);

  select id, is_admin into v_role_id, v_role_admin from public.roles where key = p_role_key;
  if v_role_id is null then
    raise exception 'Unknown role: %', p_role_key using errcode = '22023';
  end if;

  if p_department_id is not null
     and not exists (select 1 from public.departments where id = p_department_id and is_active) then
    raise exception 'Department not found or inactive' using errcode = '22023';
  end if;

  insert into public.profiles (id, account_type, full_name, contact_email, phone, department_id, designation, join_date, employee_code)
  values (p_user_id,
          case when v_role_admin then 'admin' else 'employee' end,
          btrim(p_full_name), p_contact_email, p_phone, p_department_id, p_designation,
          coalesce(p_join_date, private.today_ist()),
          null)  -- assigned by trigger
  returning employee_code into v_code;

  insert into public.user_roles (user_id, role_id) values (p_user_id, v_role_id);

  return v_code;
end;
$$;

-- setup_token_issue: record who issued the link.
create or replace function public.setup_token_issue(p_user_id uuid, p_token_hash text, p_created_by uuid)
returns timestamptz
language plpgsql security definer
set search_path = ''
as $$
declare
  v_hours   integer;
  v_expires timestamptz;
begin
  perform set_config('app.actor_id', coalesce(p_created_by::text, ''), true);

  if not exists (select 1 from public.profiles where id = p_user_id and is_active) then
    raise exception 'User not found or not active' using errcode = '22023';
  end if;

  select setup_link_expiry_hours into v_hours from public.settings;
  v_expires := now() + make_interval(hours => v_hours);

  update public.setup_tokens
     set revoked_at = now()
   where user_id = p_user_id and used_at is null and revoked_at is null;

  insert into public.setup_tokens (user_id, token_hash, expires_at, created_by)
  values (p_user_id, p_token_hash, v_expires, p_created_by);

  return v_expires;
end;
$$;

revoke execute on function public.provision_profile(uuid, text, text, text, uuid, text, date, text, uuid) from public, anon, authenticated;
grant  execute on function public.provision_profile(uuid, text, text, text, uuid, text, date, text, uuid) to service_role;
revoke execute on function public.setup_token_issue(uuid, text, uuid) from public, anon, authenticated;
grant  execute on function public.setup_token_issue(uuid, text, uuid) to service_role;
