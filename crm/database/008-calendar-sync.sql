-- Private hourly snapshot; no customer names, contacts, titles or amounts leave the database.
-- Only activate after the Google app-created calendar is authorised by the owner.
create or replace function holiday_host_automation.queue_calendar_sync()
returns bigint language plpgsql security invoker set search_path = '' as $$
declare secret text; events jsonb; signature text; epoch bigint; canonical text;
begin
 select decrypted_secret into secret from vault.decrypted_secrets where name='holiday_host_daily_reminder_hook';
 if secret is null then raise exception 'Calendar hook secret is missing'; end if;
 epoch:=floor(extract(epoch from clock_timestamp()))::bigint;
 with p as (
  select (now() at time zone 'Asia/Kolkata')::date as today,
  'b7e09326-4e26-4318-bfcf-5f5b759671c9'::uuid as team
 ), ledger as (
  select r.data->>'bookingId' as booking,
  sum(case when r.data->>'kind'='Customer receipt' then case when r.data->>'amount' ~ '^[0-9]+(\.[0-9]+)?$' then (r.data->>'amount')::numeric else 0 end
  when r.data->>'kind'='Customer refund' then -case when r.data->>'amount' ~ '^[0-9]+(\.[0-9]+)?$' then (r.data->>'amount')::numeric else 0 end else 0 end) as net
  from public.crm_payments r,p where r.team_id=p.team and not r.archived and r.data->>'status'='Verified' group by r.data->>'bookingId'
 ), all_events as (
 select t.id::text as id,'followup'::text as type,t.data->>'due' as event_date from public.crm_tasks t,p where t.team_id=p.team and not t.archived and coalesce(t.data->>'done','false')<>'true'
 union all select b.id::text,'arrival',b.data->>'start' from public.crm_bookings b,p where b.team_id=p.team and not b.archived and b.data->>'status' not in ('Cancelled','Completed')
 union all select o.id::text,'arrangement',o.data->>'due' from public.crm_operations o,p where o.team_id=p.team and not o.archived and o.data->>'status'<>'Completed'
 union all select d.id::text,'document',d.data->>'expiry' from public.crm_documents d,p where d.team_id=p.team and not d.archived and coalesce(d.data->>'recordType','')<>'travel-itinerary'
 union all select b.id::text,'payment',b.data->>'paymentDue' from public.crm_bookings b cross join p left join ledger l on l.booking=b.id::text where b.team_id=p.team and not b.archived and b.data->>'status' not in ('Cancelled','Completed')
 and round(case when b.data->>'total' ~ '^[0-9]+(\.[0-9]+)?$' then (b.data->>'total')::numeric else 0 end - case when b.data->>'paid' ~ '^[0-9]+(\.[0-9]+)?$' then (b.data->>'paid')::numeric else 0 end - coalesce(l.net,0),2)>0
 ), matching as (
 select id,type,event_date from all_events,p where event_date ~ '^\d{4}-\d{2}-\d{2}$' and event_date>=p.today::text and event_date<=(p.today+365)::text
 )
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'type',type,'date',event_date) order by type,id),'[]'::jsonb),
 coalesce(string_agg(type||','||id||','||event_date,';' order by type,id),'')
 into events,canonical from matching;
 if jsonb_array_length(events)>250 then raise exception 'Calendar safety limit exceeded; no snapshot sent'; end if;
 signature:=encode(extensions.hmac('calendar|'||epoch::text||'|'||canonical,secret,'sha256'),'hex');
 return net.http_post(url:='https://holiday-host-crm.holidayhost07.workers.dev/api/internal/calendar-sync',headers:=jsonb_build_object('Content-Type','application/json','x-holiday-host-calendar-signature',signature),body:=jsonb_build_object('timestamp',epoch,'events',events),timeout_milliseconds:=60000);
end;
$$;
revoke all on function holiday_host_automation.queue_calendar_sync() from public,anon,authenticated;
-- After consent and successful manual sync:
-- select cron.schedule('holiday-host-calendar-sync','15 * * * *','select holiday_host_automation.queue_calendar_sync();');
