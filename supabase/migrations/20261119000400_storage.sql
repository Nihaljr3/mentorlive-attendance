-- =====================================================================
-- MENTORLIVE Attendance · Step 2 · Part 4: leave document storage
-- Private bucket. Files go under "<user id>/<file name>".
-- Employees upload and read only their own folder; admins read all.
-- No updates or deletes (documents are part of the request record).
-- TBD: accepted file types and size limit (settings.document_allowed_types,
-- settings.document_max_mb). Bucket limits are set once those are decided.
-- =====================================================================

insert into storage.buckets (id, name, public)
values ('leave-documents', 'leave-documents', false)
on conflict (id) do nothing;

create policy "leave-documents: upload to own folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'leave-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "leave-documents: read own or admin"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'leave-documents'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or (select private.is_admin())
    )
  );
