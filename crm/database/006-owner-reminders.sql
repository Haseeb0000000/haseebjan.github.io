-- Run once in Supabase project Holiday Host CRM. No customer or payment rows are written.
-- Store a dedicated random hook secret in Vault separately under holiday_host_daily_reminder_hook,
-- and the same value as REMINDER_HOOK_SECRET on the CRM Worker. Do not commit either value.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
create schema if not exists holiday_host_automation;
revoke all on schema holiday_host_automation from public, anon, authenticated;
create or replace function holiday_host_automation.reminder_counts()
returns jsonb language sql stable security invoker set search_path = '' as $$
with p as (
 select (now() at time zone 'Asia/Kolkata')::date as day,
 'b7e09326-4e26-4318-bfcf-5f5b759671c9'::uuid as team
), ledger as (
 select r.data->>'bookingId' as booking,
 sum(case when r.data->>'kind'='Customer receipt' then
 case when r.data->>'amount' ~ '^[0-9]+(\.[0-9]+)?$' then (r.data->>'amount')::numeric else 0 end
 when r.data->>'kind'='Customer refund' then
 -case when r.data->>'amount' ~ '^[0-9]+(\.[0-9]+)?$' then (r.data->>'amount')::numeric else 0 end
 else 0 end) as net
 from public.crm_payments r,p where r.team_id=p.team and not r.archived and r.data->>'status'='Verified'
 group by r.data->>'bookingId'
), balances as (
 select b.data->>'paymentDue' as due,
 round(case when b.data->>'total' ~ '^[0-9]+(\.[0-9]+)?$' then (b.data->>'total')::numeric else 0 end
 - case when b.data->>'paid' ~ '^[0-9]+(\.[0-9]+)?$' then (b.data->>'paid')::numeric else 0 end
 - coalesce(l.net,0),2) as balance
 from public.crm_bookings b cross join p left join ledger l on l.booking=b.id::text
 where b.team_id=p.team and not b.archived and b.data->>'status' not in ('Cancelled','Completed')
)
select jsonb_build_object(
 'date',p.day::text,
 'newLeads',(select count(*) from public.crm_enquiries e where e.team_id=p.team and not e.archived and e.data->>'stage'='New'),
 'followups',(select count(*) from public.crm_tasks t where t.team_id=p.team and not t.archived and coalesce(t.data->>'done','false')<>'true' and t.data->>'due' ~ '^\d{4}-\d{2}-\d{2}$' and t.data->>'due'<=p.day::text),
 'payments',(select count(*) from balances b where b.balance>0 and b.due ~ '^\d{4}-\d{2}-\d{2}$' and b.due<=p.day::text),
 'missingPaymentDates',(select count(*) from balances b where b.balance>0 and coalesce(b.due,'') !~ '^\d{4}-\d{2}-\d{2}$'),
 'documents',(select count(*) from public.crm_documents d where d.team_id=p.team and not d.archived and d.data->>'status'='Requested' and coalesce(d.data->>'recordType','')<>'travel-itinerary')
) from p;
$$;
revoke all on function holiday_host_automation.reminder_counts() from public, anon, authenticated;
create or replace function holiday_host_automation.queue_owner_reminder()
returns bigint language plpgsql security invoker set search_path = '' as $$
declare token text; payload jsonb;
begin
 select decrypted_secret into token from vault.decrypted_secrets where name='holiday_host_daily_reminder_hook';
 if token is null then raise exception 'Reminder hook secret is missing'; end if;
 payload := holiday_host_automation.reminder_counts();
 return net.http_post(
 url:='https://holiday-host-crm.holidayhost07.workers.dev/api/internal/owner-reminder',
 headers:=jsonb_build_object('Content-Type','application/json','x-holiday-host-reminder-token',token),
 body:=payload, timeout_milliseconds:=10000);
end;
$$;
revoke all on function holiday_host_automation.queue_owner_reminder() from public, anon, authenticated;
-- Enable only after deployed endpoint and encrypted secrets are verified:
-- select cron.schedule('holiday-host-owner-reminder','30 3 * * *','select holiday_host_automation.queue_owner_reminder();');
