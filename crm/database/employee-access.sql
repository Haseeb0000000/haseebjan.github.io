-- Dedicated Holiday Host project only. Review and apply as one transaction.
begin;
alter table public.crm_memberships add column if not exists active boolean not null default true;
alter table public.crm_memberships add column if not exists permissions jsonb;
alter table public.crm_memberships add column if not exists display_name text;
alter table public.crm_memberships add column if not exists email text;
alter table public.crm_memberships add column if not exists invited_at timestamptz;
update public.crm_memberships m set email=u.email from auth.users u where u.id=m.user_id and m.email is null;
alter table public.crm_memberships add constraint crm_permissions_object check(permissions is null or jsonb_typeof(permissions)='object');
grant usage on schema crm_private to authenticated;
create or replace function crm_private.can_access(target_team uuid, module text, editing boolean default false)
returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.crm_memberships m where m.user_id=(select auth.uid()) and m.team_id=target_team and m.active and
 (m.role='owner' or (module not in ('payments','campaigns','settings','activity','employees','reports') and
 case when m.permissions is null then module in ('enquiries','tasks','quotes','bookings','suppliers','operations','itineraries','documents','templates','assistant')
 else coalesce(m.permissions->>module,'none') in (select unnest(case when editing then array['edit'] else array['view','edit'] end)) end)));
$$;
revoke all on function crm_private.can_access(uuid,text,boolean) from public,anon;
grant execute on function crm_private.can_access(uuid,text,boolean) to authenticated;
do $$ declare item text; rule record; module_sql text;begin
 foreach item in array array['enquiries','tasks','quotes','bookings','suppliers','payments','operations','documents','interactions','campaigns','templates','settings','activity'] loop
  for rule in select policyname from pg_policies where schemaname='public' and tablename='crm_'||item loop
   execute format('drop policy %I on public.%I',rule.policyname,'crm_'||item);
  end loop;
  module_sql:=case when item='documents' then '(case when data->>''recordType''=''travel-itinerary'' then ''itineraries'' else ''documents'' end)' when item='interactions' then quote_literal('enquiries') else quote_literal(item) end;
  execute format('create policy employee_read on public.%I for select to authenticated using(crm_private.can_access(team_id,%s,false))','crm_'||item,module_sql);
  if item<>'activity' then
   execute format('create policy employee_insert on public.%I for insert to authenticated with check(crm_private.can_access(team_id,%s,true) and created_by=(select auth.uid()))','crm_'||item,module_sql);
   execute format('create policy employee_update on public.%I for update to authenticated using(crm_private.can_access(team_id,%s,true)) with check(crm_private.can_access(team_id,%s,true))','crm_'||item,module_sql,module_sql);
  end if;
 end loop;
end $$;
-- Suspended users lose database access even with an existing session token.
drop policy if exists crm_document_read on storage.objects;
drop policy if exists crm_document_upload on storage.objects;
create policy crm_document_read on storage.objects for select to authenticated using(bucket_id='crm-documents' and exists(select 1 from public.crm_documents d where d.team_id::text=(storage.foldername(name))[1] and d.data->>'objectPath'=name and not d.archived));
create policy crm_document_upload on storage.objects for insert to authenticated with check(bucket_id='crm-documents' and exists(select 1 from public.crm_memberships m where m.user_id=(select auth.uid()) and m.team_id::text=(storage.foldername(name))[1] and crm_private.can_access(m.team_id,'documents',true)));
-- Only the server-side invitation function writes memberships. No staff or owner
-- browser session is granted direct membership INSERT/UPDATE/DELETE access.
revoke insert,update,delete on public.crm_memberships from anon,authenticated;
create or replace function crm_private.protect_owner_membership() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='UPDATE' and old.role='owner' and (new.user_id,new.team_id,new.role,new.active,new.permissions) is distinct from (old.user_id,old.team_id,old.role,old.active,old.permissions) then raise exception 'Owner access cannot be changed by employee management';end if;
 if new.role='owner' and current_user<>'postgres' and (tg_op='INSERT' or old.role<>'owner') then raise exception 'Employee management cannot create owners';end if;
 return new;
end $$;
revoke all on function crm_private.protect_owner_membership() from public,anon,authenticated;
create trigger protect_owner_access before insert or update on public.crm_memberships for each row execute function crm_private.protect_owner_membership();
-- Internal invitation service only; browser roles remain read-only on membership.
grant select,insert,update on public.crm_memberships to service_role;
grant insert on public.crm_activity to service_role;
notify pgrst,'reload schema';
commit;
