-- Additive migration. Existing booking/payment records are untouched.
begin;
create table public.crm_accounting (
 id uuid primary key default gen_random_uuid(), team_id uuid not null,
 data jsonb not null check(jsonb_typeof(data)='object'),
 archived boolean not null default false,
 created_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 constraint accounting_kind_status check (
  coalesce((data->>'kind'='Invoice draft' and data->>'status'='Draft') or
  (data->>'kind' in ('Supplier bill','Trip expense','Business overhead') and data->>'status' in ('Recorded','Voided') and (data->>'amount')::numeric>0),false))
);
alter table public.crm_accounting enable row level security;
revoke all on public.crm_accounting from public,anon,authenticated;
grant select,insert,update on public.crm_accounting to authenticated;
-- The existing payments permission is owner-only at database level.
create policy accounting_read on public.crm_accounting for select to authenticated using(crm_private.can_access(team_id,'payments',false));
create policy accounting_insert on public.crm_accounting for insert to authenticated with check(crm_private.can_access(team_id,'payments',true) and created_by=(select auth.uid()) and archived=false);
create policy accounting_update on public.crm_accounting for update to authenticated using(crm_private.can_access(team_id,'payments',true)) with check(crm_private.can_access(team_id,'payments',true) and archived=false);
create index crm_accounting_team on public.crm_accounting(team_id,archived,created_at);
create unique index crm_accounting_bill_ref on public.crm_accounting(team_id,(data->>'supplierId'),lower(btrim(data->>'reference'))) where not archived and data->>'kind'='Supplier bill' and data->>'status'='Recorded';
create trigger touch_updated_at before update on public.crm_accounting for each row execute function public.crm_touch_updated_at();
create trigger record_audit after insert or update on public.crm_accounting for each row execute function crm_private.audit_record();
-- Enforce links and void integrity for direct REST calls as well.
create function crm_private.check_accounting() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='UPDATE' and (old.team_id<>new.team_id or old.data->>'kind' is distinct from new.data->>'kind' or old.data->>'status'='Voided') then
  raise exception 'CRM: Voided records and record types are locked.';
 end if;
 if new.data->>'kind'<>'Business overhead' and not exists (select 1 from public.crm_bookings b where b.id::text=new.data->>'bookingId' and b.team_id=new.team_id and not b.archived) then
  raise exception 'CRM: Choose a booking in this workspace.';
 end if;
 if new.data->>'kind'='Business overhead' and coalesce(new.data->>'bookingId','')<>'' then raise exception 'CRM: Business overhead cannot link to a booking.';end if;
 if new.data->>'kind'='Supplier bill' and not exists (select 1 from public.crm_suppliers s where s.id::text=new.data->>'supplierId' and s.team_id=new.team_id and not s.archived) then
  raise exception 'CRM: Choose a supplier in this workspace.';
 end if;
 if new.data->>'status'='Voided' and btrim(coalesce(new.data->>'notes',''))='' then raise exception 'CRM: Add a void reason.';end if;
 return new;
end $$;
revoke all on function crm_private.check_accounting() from public,anon,authenticated;
create trigger accounting_integrity before insert or update on public.crm_accounting for each row execute function crm_private.check_accounting();
commit;
