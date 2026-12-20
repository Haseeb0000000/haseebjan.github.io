-- Owner can back up archived document attachments; staff cannot.
-- This is SELECT-only, and keeps existing policy and private bucket unchanged.
create policy crm_owner_archived_document_backup on storage.objects
for select to authenticated
using (
 bucket_id = 'crm-documents'
 and exists (
  select 1 from public.crm_documents d
  join public.crm_memberships m on m.team_id=d.team_id
  where d.archived
    and d.team_id::text=(storage.foldername(objects.name))[1]
    and d.data->>'objectPath'=objects.name
    and m.user_id=(select auth.uid())
    and m.role='owner' and m.active
 )
);
