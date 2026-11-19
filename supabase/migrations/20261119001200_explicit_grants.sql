-- =====================================================================
-- MENTORLIVE Attendance · Step 10: explicit table privileges
-- Newer Supabase projects no longer grant table privileges to the API
-- roles by default (production had none; staging had them). RLS only
-- narrows privileges that exist, so grant them explicitly here.
--   anon          : nothing (unchanged)
--   authenticated : select/insert/update/delete, then RLS decides per row
--                   (most tables have no insert/update/delete policy, so
--                   those stay denied)
--   service_role  : everything (server only; bypasses RLS)
-- Safe to run on a project that already has these grants.
-- =====================================================================

grant usage on schema public to authenticated, service_role;

grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

-- never for anonymous visitors, and never the statements RLS does not cover
revoke all on all tables in schema public from anon;
revoke truncate, references, trigger on all tables in schema public from authenticated;

-- private schema: server only
grant usage on schema private to service_role;
grant all on all tables in schema private to service_role;

-- tables created by later migrations get the same
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to authenticated, service_role;
