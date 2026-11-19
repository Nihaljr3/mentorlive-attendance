-- =====================================================================
-- MENTORLIVE Attendance · Step 3: login support
--   * login lockout (5 tries, unlock after 30 minutes, admin can unlock sooner)
--   * one-time setup links (48 hours, single use, stored only as a hash)
--   * profile provisioning (profile + role in one transaction)
-- All functions here are for the SERVER only (service role).
-- Signed-in users and anonymous visitors cannot call them.
-- =====================================================================

-- Decided in step 3: the lock lifts after 30 minutes.
alter table public.settings alter column lockout_duration_minutes set default 30;
update public.settings set lockout_duration_minutes = 30 where lockout_duration_minutes is null;

-- ---------------------------------------------------------------------
-- Setup tokens. Only the SHA-256 hash of the link token is stored.
-- ---------------------------------------------------------------------
create table public.setup_tokens (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete restrict,
  token_hash  text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  expires_at  timestamptz not null,
  used_at     timestamptz,
  revoked_at  timestamptz,
  created_by  uuid references public.profiles (id) on delete restrict,
  created_at  timestamptz not null default now()
);
create index setup_tokens_user_idx on public.setup_tokens (user_id, created_at);

alter table public.setup_tokens enable row level security;

-- Admins can see when links were sent and used (the hash is useless without the link).
create policy "setup_tokens: admin read"
  on public.setup_tokens for select to authenticated
  using ((select private.is_admin()));
-- No write policies: written only by the server.

revoke all on public.setup_tokens from anon;
revoke insert, update, delete, truncate, references, trigger on public.setup_tokens from authenticated;

create trigger audit after insert or update or delete on public.setup_tokens
  for each row execute function private.audit_row();

-- ---------------------------------------------------------------------
-- Login lockout
-- ---------------------------------------------------------------------

-- Returns the time the code is locked until, or null if not locked.
create or replace function public.login_lock_status(p_code text)
returns timestamptz
language sql stable security definer
set search_path = ''
as $$
  select locked_until
  from public.login_lockouts
  where employee_code = upper(p_code)
    and locked_until is not null
    and locked_until > now()
$$;

-- Records a failed login. Returns locked_until if this failure caused (or is under) a lock.
-- Rows are kept for any well-formed code, existing or not, so the response never
-- reveals whether a code exists.
create or replace function public.login_register_failure(p_code text)
returns timestamptz
language plpgsql security definer
set search_path = ''
as $$
declare
  v_code      text := upper(p_code);
  v_max       integer;
  v_minutes   integer;
  v_attempts  integer;
  v_locked    timestamptz;
begin
  select lockout_max_attempts, lockout_duration_minutes into v_max, v_minutes from public.settings;

  insert into public.login_lockouts as l (employee_code, failed_attempts, last_failed_at)
  values (v_code, 1, now())
  on conflict (employee_code) do update
    set failed_attempts = case
                            -- an expired lock starts a fresh count
                            when l.locked_until is not null and l.locked_until <= now() then 1
                            else l.failed_attempts + 1
                          end,
        locked_until    = case when l.locked_until is not null and l.locked_until <= now() then null else l.locked_until end,
        last_failed_at  = now()
  returning failed_attempts, locked_until into v_attempts, v_locked;

  if v_locked is null and v_attempts >= v_max then
    -- null duration = stays locked until an admin unlocks
    v_locked := case when v_minutes is null then 'infinity'::timestamptz
                     else now() + make_interval(mins => v_minutes) end;
    update public.login_lockouts set locked_until = v_locked where employee_code = v_code;
  end if;

  return v_locked;
end;
$$;

-- Successful login: reset the count.
create or replace function public.login_clear_failures(p_code text)
returns void
language sql security definer
set search_path = ''
as $$
  delete from public.login_lockouts where employee_code = upper(p_code)
$$;

-- ---------------------------------------------------------------------
-- Setup links
-- ---------------------------------------------------------------------

-- Issue a new link for a user. Older unused links are cancelled.
create or replace function public.setup_token_issue(p_user_id uuid, p_token_hash text, p_created_by uuid)
returns timestamptz
language plpgsql security definer
set search_path = ''
as $$
declare
  v_hours   integer;
  v_expires timestamptz;
begin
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

-- Look up a still-valid link. Returns nothing if expired, used, cancelled or the user is inactive.
create or replace function public.setup_token_lookup(p_token_hash text)
returns table (user_id uuid, employee_code text, full_name text, expires_at timestamptz)
language sql stable security definer
set search_path = ''
as $$
  select p.id, p.employee_code, p.full_name, t.expires_at
  from public.setup_tokens t
  join public.profiles p on p.id = t.user_id
  where t.token_hash = p_token_hash
    and t.used_at is null
    and t.revoked_at is null
    and t.expires_at > now()
    and p.is_active
$$;

-- Mark a link as used. Returns the user id, or null if it was no longer valid.
create or replace function public.setup_token_consume(p_token_hash text)
returns uuid
language sql security definer
set search_path = ''
as $$
  update public.setup_tokens
     set used_at = now()
   where token_hash = p_token_hash
     and used_at is null
     and revoked_at is null
     and expires_at > now()
  returning user_id
$$;

-- ---------------------------------------------------------------------
-- Provisioning: create the profile and role together. Returns the new code.
-- The auth user must already exist (the server creates it first).
-- ---------------------------------------------------------------------
create or replace function public.provision_profile(
  p_user_id       uuid,
  p_role_key      text,
  p_full_name     text,
  p_contact_email text default null,
  p_department_id uuid default null,
  p_designation   text default null,
  p_join_date     date default null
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
  select id, is_admin into v_role_id, v_role_admin from public.roles where key = p_role_key;
  if v_role_id is null then
    raise exception 'Unknown role: %', p_role_key using errcode = '22023';
  end if;

  insert into public.profiles (id, account_type, full_name, contact_email, department_id, designation, join_date, employee_code)
  values (p_user_id,
          case when v_role_admin then 'admin' else 'employee' end,
          p_full_name, p_contact_email, p_department_id, p_designation,
          coalesce(p_join_date, private.today_ist()),
          null)  -- assigned by trigger
  returning employee_code into v_code;

  insert into public.user_roles (user_id, role_id) values (p_user_id, v_role_id);

  return v_code;
end;
$$;

-- ---------------------------------------------------------------------
-- Server only
-- ---------------------------------------------------------------------
revoke execute on function public.login_lock_status(text)                                 from public, anon, authenticated;
revoke execute on function public.login_register_failure(text)                            from public, anon, authenticated;
revoke execute on function public.login_clear_failures(text)                              from public, anon, authenticated;
revoke execute on function public.setup_token_issue(uuid, text, uuid)                     from public, anon, authenticated;
revoke execute on function public.setup_token_lookup(text)                                from public, anon, authenticated;
revoke execute on function public.setup_token_consume(text)                               from public, anon, authenticated;
revoke execute on function public.provision_profile(uuid, text, text, text, uuid, text, date) from public, anon, authenticated;

grant execute on function public.login_lock_status(text)                                 to service_role;
grant execute on function public.login_register_failure(text)                            to service_role;
grant execute on function public.login_clear_failures(text)                              to service_role;
grant execute on function public.setup_token_issue(uuid, text, uuid)                     to service_role;
grant execute on function public.setup_token_lookup(text)                                to service_role;
grant execute on function public.setup_token_consume(text)                               to service_role;
grant execute on function public.provision_profile(uuid, text, text, text, uuid, text, date) to service_role;
