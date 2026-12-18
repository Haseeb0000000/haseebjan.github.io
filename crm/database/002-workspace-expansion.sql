-- Apply after schema.sql in the dedicated Holiday Host project only.
-- This has not been applied to the live project by the preview deployment.
begin;
do $$ declare item text;begin foreach item in array array['payments','operations','documents','interactions','campaigns','templates','settings'] loop
 execute format('create table public.crm_%I (id uuid primary key default gen_random_uuid(),team_id uuid not null,data jsonb not null check(jsonb_typeof(data)=''object''),archived boolean not null default false,created_by uuid references auth.users(id) on delete set null,created_at timestamptz not null default now(),updated_at timestamptz not null default now())',item);
 execute format('alter table public.crm_%I enable row level security',item);
 execute format('revoke all on public.crm_%I from anon,authenticated',item);
 execute format('grant select,insert,update on public.crm_%I to authenticated',item);
 if item in ('payments','campaigns') then
  execute format('create policy team_read on public.crm_%I for select to authenticated using(team_id in(select team_id from public.crm_memberships where user_id=(select auth.uid()) and role=''owner''))',item);
 else execute format('create policy team_read on public.crm_%I for select to authenticated using(team_id in(select team_id from public.crm_memberships where user_id=(select auth.uid())))',item);end if;
 if item in ('payments','campaigns','settings') then
  execute format('create policy owner_insert on public.crm_%I for insert to authenticated with check(team_id in(select team_id from public.crm_memberships where user_id=(select auth.uid()) and role=''owner'') and created_by=(select auth.uid()))',item);
  execute format('create policy owner_update on public.crm_%I for update to authenticated using(team_id in(select team_id from public.crm_memberships where user_id=(select auth.uid()) and role=''owner'')) with check(team_id in(select team_id from public.crm_memberships where user_id=(select auth.uid()) and role=''owner''))',item);
 else
  execute format('create policy team_insert on public.crm_%I for insert to authenticated with check(team_id in(select team_id from public.crm_memberships where user_id=(select auth.uid())) and created_by=(select auth.uid()))',item);
  execute format('create policy team_update on public.crm_%I for update to authenticated using(team_id in(select team_id from public.crm_memberships where user_id=(select auth.uid()))) with check(team_id in(select team_id from public.crm_memberships where user_id=(select auth.uid())))',item);
 end if;
 execute format('create index on public.crm_%I(team_id,archived,created_at)',item);
 execute format('create trigger touch_updated_at before update on public.crm_%I for each row execute function public.crm_touch_updated_at()',item);
end loop;end $$;
create unique index crm_unique_payment_reference on public.crm_payments(team_id,lower(data->>'reference'),(data->>'kind')) where archived=false and (data->>'status')<>'Voided';
create unique index crm_one_active_settings on public.crm_settings(team_id) where archived=false;
create table public.crm_activity(id uuid primary key default gen_random_uuid(),team_id uuid not null,data jsonb not null,archived boolean not null default false,created_at timestamptz not null default now(),updated_at timestamptz not null default now());
alter table public.crm_activity enable row level security;
revoke all on public.crm_activity from anon,authenticated;
grant select on public.crm_activity to authenticated;
create policy activity_read on public.crm_activity for select to authenticated using(team_id in(select team_id from public.crm_memberships where user_id=(select auth.uid())));
create index on public.crm_activity(team_id,created_at);
create schema if not exists crm_private;
revoke all on schema crm_private from public,anon,authenticated;
-- The definer is necessary only to append an immutable audit event. No callable public RPC is created.
create function crm_private.audit_record() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.crm_activity(team_id,data) values(new.team_id,jsonb_build_object('action',case when tg_op='INSERT' then 'Created' when new.archived and not old.archived then 'Archived' else 'Updated' end,'recordType',replace(tg_table_name,'crm_',''),'recordId',new.id,'actor',coalesce(auth.uid()::text,'Database administrator')));
 return new;
end $$;
revoke all on function crm_private.audit_record() from public,anon,authenticated;
do $$ declare item text;begin foreach item in array array['enquiries','tasks','quotes','bookings','suppliers','payments','operations','documents','interactions','campaigns','templates','settings'] loop
 execute format('create trigger record_audit after insert or update on public.crm_%I for each row execute function crm_private.audit_record()',item);
end loop;end $$;
-- Serialize each booking's ledger changes so parallel requests cannot over-receive or over-refund.
create function crm_private.check_payment() returns trigger language plpgsql security definer set search_path='' as $$
declare booking_row public.crm_bookings%rowtype; net numeric; amount numeric; payment_kind text;begin
 select * into booking_row from public.crm_bookings where id=(new.data->>'bookingId')::uuid and team_id=new.team_id and archived=false for update;
 if not found then raise exception 'A payment must link to an existing booking';end if;
 if tg_op='UPDATE' and old.data->>'status'='Verified' and (new.data->>'amount',new.data->>'kind',new.data->>'bookingId',new.data->>'reference') is distinct from (old.data->>'amount',old.data->>'kind',old.data->>'bookingId',old.data->>'reference') then raise exception 'Verified payment details are immutable; void and enter a new record';end if;
 amount:=(new.data->>'amount')::numeric;payment_kind:=new.data->>'kind';
 if amount<=0 or payment_kind not in ('Customer receipt','Customer refund','Supplier payment') or new.data->>'status' not in ('Pending','Verified','Voided') then raise exception 'Invalid payment details';end if;
 if new.data->>'status'='Verified' and not coalesce((new.data->>'checked')::boolean,false) then raise exception 'Verify the transaction before recording it as verified';end if;
 select coalesce(sum(case when data->>'kind'='Customer receipt' then (data->>'amount')::numeric when data->>'kind'='Customer refund' then -(data->>'amount')::numeric else 0 end),0) into net from public.crm_payments where team_id=new.team_id and data->>'bookingId'=new.data->>'bookingId' and id<>new.id and archived=false and data->>'status'='Verified';
 net:=net+coalesce((booking_row.data->>'paid')::numeric,0);
 if new.archived=false and new.data->>'status'='Verified' then net:=net+case when payment_kind='Customer receipt' then amount when payment_kind='Customer refund' then -amount else 0 end;end if;
 if net<0 or net>(booking_row.data->>'total')::numeric then raise exception 'The payment would exceed the booking balance or refundable amount';end if;
 return new;
end $$;
revoke all on function crm_private.check_payment() from public,anon,authenticated;
create trigger payment_integrity before insert or update on public.crm_payments for each row execute function crm_private.check_payment();
create function crm_private.protect_opening_balance() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' and new.data->>'paid' is distinct from old.data->>'paid' then
  if auth.uid() is not null and not exists(select 1 from public.crm_memberships where user_id=auth.uid() and team_id=new.team_id and role='owner') then raise exception 'Only the owner may adjust the opening balance';end if;
  if exists(select 1 from public.crm_payments where team_id=new.team_id and data->>'bookingId'=new.id::text and archived=false and data->>'status'<>'Voided') then raise exception 'Opening balances are locked after ledger activity';end if;
 end if;
 if tg_op='INSERT' and coalesce((new.data->>'paid')::numeric,0)>0 and auth.uid() is not null and not exists(select 1 from public.crm_memberships where user_id=auth.uid() and team_id=new.team_id and role='owner') then raise exception 'Only the owner may set an opening payment balance';end if;
 return new;
end $$;
revoke all on function crm_private.protect_opening_balance() from public,anon,authenticated;
create trigger booking_opening_balance before insert or update on public.crm_bookings for each row execute function crm_private.protect_opening_balance();
-- Private attachments. No public bucket and no anonymous object access.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('crm-documents','crm-documents',false,8388608,array['application/pdf','image/jpeg','image/png','image/webp']);
create policy crm_document_read on storage.objects for select to authenticated using(bucket_id='crm-documents' and (storage.foldername(name))[1] in(select team_id::text from public.crm_memberships where user_id=(select auth.uid())));
create policy crm_document_upload on storage.objects for insert to authenticated with check(bucket_id='crm-documents' and (storage.foldername(name))[1] in(select team_id::text from public.crm_memberships where user_id=(select auth.uid())));
commit;
