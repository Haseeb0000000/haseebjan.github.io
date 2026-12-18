-- Run only in the dedicated Holiday Host project, after reviewing the setup guide.
begin;
create table if not exists public.crm_memberships (
 user_id uuid primary key references auth.users(id) on delete cascade,
 team_id uuid not null,
 role text not null check(role in ('owner','staff')),
 created_at timestamptz not null default now()
);
alter table public.crm_memberships enable row level security;
revoke all on public.crm_memberships from anon, authenticated;
grant select on public.crm_memberships to authenticated;
create policy own_membership on public.crm_memberships for select to authenticated using(user_id=(select auth.uid()));
-- Staff cannot add themselves or change their own role. Memberships are managed by the owner in the database dashboard.
do $$ declare item text; begin
 foreach item in array array['enquiries','tasks','quotes','bookings','suppliers'] loop
  execute format('create table public.crm_%I (id uuid primary key default gen_random_uuid(), team_id uuid not null, data jsonb not null check(jsonb_typeof(data)=''object''), archived boolean not null default false, created_by uuid references auth.users(id) on delete set null, created_at timestamptz not null default now(), updated_at timestamptz not null default now())',item);
  execute format('alter table public.crm_%I enable row level security',item);
  execute format('revoke all on public.crm_%I from anon,authenticated',item);
  execute format('grant select,insert,update on public.crm_%I to authenticated',item);
  execute format('create policy team_read on public.crm_%I for select to authenticated using(team_id in(select team_id from public.crm_memberships where user_id=(select auth.uid())))',item);
  execute format('create policy team_insert on public.crm_%I for insert to authenticated with check(team_id in(select team_id from public.crm_memberships where user_id=(select auth.uid())) and created_by=(select auth.uid()))',item);
  execute format('create policy team_update on public.crm_%I for update to authenticated using(team_id in(select team_id from public.crm_memberships where user_id=(select auth.uid()))) with check(team_id in(select team_id from public.crm_memberships where user_id=(select auth.uid())))',item);
  execute format('create index on public.crm_%I(team_id,archived,created_at)',item);
 end loop;
end $$;
-- One active booking per quote, enforced even when requests arrive together.
create unique index crm_one_active_booking_per_quote on public.crm_bookings(team_id,(data->>'quoteId')) where archived=false and (data->>'status')<>'Cancelled';
create or replace function public.crm_touch_updated_at() returns trigger language plpgsql security invoker set search_path='' as $$ begin new.updated_at=now();return new;end $$;
revoke all on function public.crm_touch_updated_at() from public;
do $$ declare item text; begin foreach item in array array['enquiries','tasks','quotes','bookings','suppliers'] loop execute format('create trigger touch_updated_at before update on public.crm_%I for each row execute function public.crm_touch_updated_at()',item);end loop;end $$;
commit;
