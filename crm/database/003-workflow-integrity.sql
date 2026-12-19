-- Narrow trigger-only checks; no additional user permissions or public access.
begin;
create or replace function crm_private.protect_workflow() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='crm_payments' then
  if new.archived then raise exception 'CRM: Void a payment with a reason instead of archiving it.'; end if;
  if tg_op='UPDATE' then
   if old.data->>'status'='Verified' and new.data->>'status'='Pending' then
    raise exception 'CRM: Void a verified transaction with a reason instead of returning it to pending.';
   end if;
   if old.data->>'status'='Voided' and new.data->>'status'<>'Voided' then
    raise exception 'CRM: A voided transaction cannot be reactivated. Create a replacement record.';
   end if;
  end if;
  if new.data->>'status'='Voided' and coalesce(trim(new.data->>'notes'),'')='' then
   raise exception 'CRM: Add a reason before voiding a transaction.';
  end if;
 end if;
 if tg_table_name='crm_bookings' and new.data->>'status' in ('Confirmed','Travelling','Completed')
  and not coalesce((new.data->>'suppliersConfirmed')::boolean,false) then
  raise exception 'CRM: Confirm supplier arrangements before confirming or starting the trip.';
 end if;
 if tg_op='UPDATE' and tg_table_name='crm_quotes' and new.data->>'status'<>'Accepted'
  and exists(select 1 from public.crm_bookings b where b.team_id=new.team_id and not b.archived and b.data->>'quoteId'=new.id::text and b.data->>'status'<>'Cancelled') then
  raise exception 'CRM: This accepted quote has an active booking. Keep its accepted status or cancel the booking first.';
 end if;
 if tg_op='UPDATE' and new.archived and not old.archived then
  if tg_table_name='crm_enquiries' and (
   exists(select 1 from public.crm_tasks r where r.team_id=new.team_id and not r.archived and r.data->>'enquiryId'=new.id::text)
   or exists(select 1 from public.crm_quotes r where r.team_id=new.team_id and not r.archived and r.data->>'enquiryId'=new.id::text)
   or exists(select 1 from public.crm_bookings r where r.team_id=new.team_id and not r.archived and r.data->>'enquiryId'=new.id::text)
   or exists(select 1 from public.crm_documents r where r.team_id=new.team_id and not r.archived and r.data->>'enquiryId'=new.id::text)
   or exists(select 1 from public.crm_interactions r where r.team_id=new.team_id and not r.archived and r.data->>'enquiryId'=new.id::text)
  ) then raise exception 'CRM: Keep this lead because other records use it. Use Lost / postponed to close the enquiry.'; end if;
  if tg_table_name='crm_quotes' and exists(select 1 from public.crm_bookings r where r.team_id=new.team_id and not r.archived and r.data->>'quoteId'=new.id::text) then
   raise exception 'CRM: Keep this quotation because a booking uses it.'; end if;
  if tg_table_name='crm_bookings' and (
   exists(select 1 from public.crm_payments r where r.team_id=new.team_id and not r.archived and r.data->>'bookingId'=new.id::text)
   or exists(select 1 from public.crm_operations r where r.team_id=new.team_id and not r.archived and r.data->>'bookingId'=new.id::text)
  ) then raise exception 'CRM: Keep this booking because payment or trip-operation records use it. Change its status instead.'; end if;
  if tg_table_name='crm_suppliers' and (
   exists(select 1 from public.crm_payments r where r.team_id=new.team_id and not r.archived and r.data->>'supplierId'=new.id::text)
   or exists(select 1 from public.crm_operations r where r.team_id=new.team_id and not r.archived and r.data->>'supplierId'=new.id::text)
  ) then raise exception 'CRM: Keep this supplier because payment or arrangement records use it.'; end if;
 end if;
 return new;
end $$;
revoke all on function crm_private.protect_workflow() from public,anon,authenticated;
do $$ declare item text; begin
 foreach item in array array['enquiries','quotes','bookings','suppliers','payments'] loop
  execute format('drop trigger if exists workflow_integrity on public.crm_%I',item);
  execute format('create trigger workflow_integrity before insert or update on public.crm_%I for each row execute function crm_private.protect_workflow()',item);
 end loop;
end $$;
commit;
