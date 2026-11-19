-- =====================================================================
-- MENTORLIVE Attendance · Step 2 · Part 1: core schema
-- All dates and times are IST (Asia/Kolkata).
-- Items marked TBD are not decided yet (see CLAUDE.md). Do not invent rules.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Private schema: helper functions and internal tables.
-- Not exposed by the Supabase API.
-- ---------------------------------------------------------------------
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- ---------------------------------------------------------------------
-- Roles
-- ---------------------------------------------------------------------
create table public.roles (
  id        smallint primary key,
  key       text not null unique check (key ~ '^[a-z_]+$'),
  name      text not null,
  is_admin  boolean not null default false
);
comment on table public.roles is 'Role list. Admin roles see all employees and approve requests.';

insert into public.roles (id, key, name, is_admin) values
  (1, 'admin',        'HR admin',               true),
  (2, 'backup_admin', 'Backup admin (founder)', true),
  (3, 'employee',     'Employee',               false);

-- ---------------------------------------------------------------------
-- Departments (used by report filters)
-- TBD: whether admins manage this list from the Settings screen.
-- ---------------------------------------------------------------------
create table public.departments (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique check (length(btrim(name)) between 1 and 100),
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Profiles: one row per login (admin or employee).
-- employee_code is assigned by the database, never by the client:
--   admins    MLA-0001, MLA-0002, ...
--   employees MLE-0001, MLE-0002, ...
-- account_type is fixed at creation. An employee can never become an admin.
-- contact_email is the person's real email (for the setup link and
-- notifications). The internal login email lives only in auth.users and is
-- never shown to the user.
-- ---------------------------------------------------------------------
create table public.profiles (
  id             uuid primary key references auth.users (id) on delete restrict,
  employee_code  text not null unique check (employee_code ~ '^ML[AE]-[0-9]{4}$'),
  account_type   text not null check (account_type in ('admin', 'employee')),
  full_name      text not null check (length(btrim(full_name)) between 1 and 120),
  contact_email  text check (contact_email is null or contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone          text check (phone is null or length(phone) <= 20),
  department_id  uuid references public.departments (id) on delete restrict,
  designation    text check (designation is null or length(designation) <= 100),
  join_date      date not null default ((now() at time zone 'Asia/Kolkata')::date),
  exit_date      date,
  is_active      boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint profiles_code_matches_type
    check ((account_type = 'admin') = (employee_code like 'MLA-%')),
  constraint profiles_exit_after_join
    check (exit_date is null or exit_date >= join_date)
);
create index profiles_department_idx on public.profiles (department_id);

-- One role per user. Writes only by the server (service role).
create table public.user_roles (
  user_id     uuid primary key references public.profiles (id) on delete restrict,
  role_id     smallint not null references public.roles (id) on delete restrict,
  created_at  timestamptz not null default now()
);

-- Code counters. Only ever go up, so a code is never reused.
create table private.code_counters (
  prefix      text primary key check (prefix in ('MLA', 'MLE')),
  last_value  integer not null default 0 check (last_value between 0 and 9999)
);
insert into private.code_counters (prefix, last_value) values ('MLA', 0), ('MLE', 0);

-- ---------------------------------------------------------------------
-- Settings: exactly one row. Admin-editable rules live here, not in code.
-- ---------------------------------------------------------------------
create table public.settings (
  id                              boolean primary key default true check (id),
  -- Office location and geofence
  office_latitude                 double precision not null default 11.2415435 check (office_latitude between -90 and 90),
  office_longitude                double precision not null default 76.1768512 check (office_longitude between -180 and 180),
  geofence_radius_m               integer not null default 75 check (geofence_radius_m between 10 and 5000),
  gps_max_accuracy_m              integer check (gps_max_accuracy_m > 0),          -- TBD: threshold to be confirmed
  -- Working rules (IST)
  check_in_opens_at               time not null default '09:30',
  late_after                      time not null default '09:40',                   -- grace: on time up to and including this time
  lunch_start                     time not null default '13:00',
  lunch_end                       time not null default '14:00',
  lunch_is_paid                   boolean not null default true,
  required_work_minutes           integer not null default 450 check (required_work_minutes > 0),  -- 7.5 h incl. lunch
  working_weekdays                smallint[] not null default '{1,2,3,4,5,6}',     -- ISO: 1 = Mon ... 7 = Sun
  -- Lates and pay
  lates_per_half_day_deduction    integer not null default 3 check (lates_per_half_day_deduction > 0),
  -- Leave
  leave_year_start_month          smallint not null default 1 check (leave_year_start_month between 1 and 12), -- TBD: Jan-Dec or Apr-Mar
  leave_prorate_new_joiners       boolean,                                          -- TBD: full 18 days or pro-rated
  leave_carry_over_max_days       numeric(4,1) not null default 3 check (leave_carry_over_max_days >= 0),
  document_allowed_types          text[],                                           -- TBD: accepted file types
  document_max_mb                 integer check (document_max_mb > 0),              -- TBD: size limit
  -- Approvals
  correction_window_working_days  integer not null default 2 check (correction_window_working_days >= 0),
  escalation_after_working_days   integer not null default 2 check (escalation_after_working_days > 0),
  -- Login
  setup_link_expiry_hours         integer not null default 48 check (setup_link_expiry_hours > 0), -- TBD: confirm 48 h
  lockout_max_attempts            integer not null default 5 check (lockout_max_attempts > 0),      -- TBD: confirm 5
  lockout_duration_minutes        integer check (lockout_duration_minutes > 0),                     -- TBD: how long / admin unlock only
  -- Leavers
  exit_record_retention_days      integer not null default 365 check (exit_record_retention_days > 0),
  updated_at                      timestamptz not null default now(),
  updated_by                      uuid references public.profiles (id),
  constraint settings_lunch_order check (lunch_end > lunch_start),
  constraint settings_late_after_open check (late_after >= check_in_opens_at),
  constraint settings_weekdays_valid check (working_weekdays <@ '{1,2,3,4,5,6,7}'::smallint[])
);
insert into public.settings default values;

-- ---------------------------------------------------------------------
-- Public holidays (not working days)
-- ---------------------------------------------------------------------
create table public.holidays (
  id            uuid primary key default gen_random_uuid(),
  holiday_date  date not null unique,
  name          text not null check (length(btrim(name)) between 1 and 100),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Leave types and balances
-- ---------------------------------------------------------------------
create table public.leave_types (
  id           uuid primary key default gen_random_uuid(),
  key          text not null unique check (key ~ '^[a-z_]+$'),
  name         text not null,
  annual_days  numeric(4,1) check (annual_days >= 0),   -- null = no fixed limit (unpaid)
  is_paid      boolean not null default true,
  is_active    boolean not null default true,
  sort_order   smallint not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
insert into public.leave_types (key, name, annual_days, is_paid, sort_order) values
  ('sick',     'Sick leave',     6,    true,  1),
  ('casual',   'Casual leave',   6,    true,  2),
  ('personal', 'Personal leave', 6,    true,  3),
  ('unpaid',   'Unpaid leave',   null, false, 4);  -- for when a type is used up; admin decides

-- leave_year = the calendar year in which that leave year starts.
-- TBD: leave year (Jan-Dec or Apr-Mar) and pro-rating for mid-year joiners.
create table public.leave_balances (
  user_id            uuid not null references public.profiles (id) on delete restrict,
  leave_type_id      uuid not null references public.leave_types (id) on delete restrict,
  leave_year         integer not null check (leave_year between 2020 and 2100),
  entitled_days      numeric(4,1) not null check (entitled_days >= 0),
  carried_over_days  numeric(4,1) not null default 0 check (carried_over_days >= 0),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  primary key (user_id, leave_type_id, leave_year)
);

-- ---------------------------------------------------------------------
-- Leave requests
-- days is calculated by the database (working days only, 0.5 for half-day).
-- TBD: half-day leave type rules and whether morning/afternoon is required.
-- TBD: whether an employee may cancel a pending request.
-- TBD: whether overlapping requests are blocked.
-- ---------------------------------------------------------------------
create table public.leave_requests (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references public.profiles (id) on delete restrict,
  leave_type_id     uuid not null references public.leave_types (id) on delete restrict,
  start_date        date not null,
  end_date          date not null,
  is_half_day       boolean not null default false,
  half_day_session  text check (half_day_session in ('morning', 'afternoon')),
  days              numeric(4,1) not null check (days > 0),
  reason            text not null check (length(btrim(reason)) between 1 and 1000),
  document_path     text check (document_path is null or length(document_path) <= 500),
  status            text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  decided_by        uuid references public.profiles (id) on delete restrict,
  decided_at        timestamptz,
  decision_note     text check (decision_note is null or length(decision_note) <= 1000),
  escalated_at      timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint leave_dates_order     check (end_date >= start_date),
  constraint leave_half_day_single check (not is_half_day or start_date = end_date),
  constraint leave_session_only_half check (is_half_day or half_day_session is null),
  constraint leave_no_self_decision check (decided_by is null or decided_by <> user_id),
  constraint leave_decision_complete check (
    (status in ('approved', 'rejected')) = (decided_by is not null and decided_at is not null))
);
create index leave_requests_user_idx   on public.leave_requests (user_id, start_date);
create index leave_requests_status_idx on public.leave_requests (status, created_at);

-- ---------------------------------------------------------------------
-- Attendance
-- One attendance_days row per employee per date. Never deleted.
-- Status logic is built in step 5. A day with no check-in stays 'pending'
-- until an admin confirms it as absent; missing check-out = 'incomplete'.
-- ---------------------------------------------------------------------
create table public.attendance_days (
  id                     uuid primary key default gen_random_uuid(),
  user_id                uuid not null references public.profiles (id) on delete restrict,
  work_date              date not null,
  status                 text not null default 'pending' check (status in (
                           'pending', 'present', 'late', 'incomplete', 'absent',
                           'on_leave', 'half_day_leave', 'holiday', 'weekly_off')),
  first_check_in_at      timestamptz,
  last_check_out_at      timestamptz,
  is_late                boolean not null default false,
  worked_minutes         integer check (worked_minutes >= 0),
  absence_confirmed_by   uuid references public.profiles (id) on delete restrict,
  absence_confirmed_at   timestamptz,
  note                   text check (note is null or length(note) <= 1000),
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  unique (user_id, work_date),
  constraint attendance_checkout_after_checkin check (
    last_check_out_at is null or (first_check_in_at is not null and last_check_out_at >= first_check_in_at)),
  constraint attendance_absent_confirmed check (
    (status = 'absent') = (absence_confirmed_by is not null))
);
create index attendance_days_date_idx on public.attendance_days (work_date);

-- Corrections (regularization). Must be submitted within the window in settings.
create table public.correction_requests (
  id                      uuid primary key default gen_random_uuid(),
  user_id                 uuid not null default auth.uid() references public.profiles (id) on delete restrict,
  work_date               date not null,
  requested_check_in_at   timestamptz,
  requested_check_out_at  timestamptz,
  reason                  text not null check (length(btrim(reason)) between 1 and 1000),
  status                  text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  decided_by              uuid references public.profiles (id) on delete restrict,
  decided_at              timestamptz,
  decision_note           text check (decision_note is null or length(decision_note) <= 1000),
  escalated_at            timestamptz,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  constraint correction_has_time check (requested_check_in_at is not null or requested_check_out_at is not null),
  constraint correction_time_order check (
    requested_check_in_at is null or requested_check_out_at is null or requested_check_out_at > requested_check_in_at),
  constraint correction_no_self_decision check (decided_by is null or decided_by <> user_id),
  constraint correction_decision_complete check (
    (status in ('approved', 'rejected')) = (decided_by is not null and decided_at is not null))
);
create index correction_requests_user_idx   on public.correction_requests (user_id, work_date);
create index correction_requests_status_idx on public.correction_requests (status, created_at);

-- Individual check-in / check-out events. Never updated or deleted.
-- Written only by the server after it verifies the geofence (step 5).
create table public.attendance_events (
  id                     uuid primary key default gen_random_uuid(),
  attendance_day_id      uuid not null references public.attendance_days (id) on delete restrict,
  user_id                uuid not null references public.profiles (id) on delete restrict,
  event_type             text not null check (event_type in ('check_in', 'check_out')),
  occurred_at            timestamptz not null default now(),
  source                 text not null default 'device' check (source in ('device', 'correction')),
  correction_request_id  uuid references public.correction_requests (id) on delete restrict,
  created_at             timestamptz not null default now(),
  constraint event_correction_link check ((source = 'correction') = (correction_request_id is not null))
);
create index attendance_events_day_idx  on public.attendance_events (attendance_day_id);
create index attendance_events_user_idx on public.attendance_events (user_id, occurred_at);

-- Location is kept in its own table so employees can never read it.
-- Stored only at check-in and check-out. Admins only.
create table public.attendance_event_locations (
  event_id                uuid primary key references public.attendance_events (id) on delete restrict,
  latitude                double precision not null check (latitude between -90 and 90),
  longitude               double precision not null check (longitude between -180 and 180),
  accuracy_m              double precision check (accuracy_m >= 0),
  distance_from_office_m  double precision not null check (distance_from_office_m >= 0),
  created_at              timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Login lockout (step 3). Written only by the server.
-- ---------------------------------------------------------------------
create table public.login_lockouts (
  employee_code    text primary key check (employee_code ~ '^ML[AE]-[0-9]{4}$'),
  failed_attempts  integer not null default 0 check (failed_attempts >= 0),
  locked_until     timestamptz,
  last_failed_at   timestamptz,
  updated_at       timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Audit log: who, what, old value, new value, time. Append-only.
-- actor_id is null when the server (service role) or a scheduled job made the change.
-- ---------------------------------------------------------------------
create table public.audit_log (
  id          bigint generated always as identity primary key,
  table_name  text not null,
  record_id   text,
  action      text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  actor_id    uuid,
  old_data    jsonb,
  new_data    jsonb,
  changed_at  timestamptz not null default now()
);
create index audit_log_table_record_idx on public.audit_log (table_name, record_id);
create index audit_log_changed_at_idx   on public.audit_log (changed_at);
