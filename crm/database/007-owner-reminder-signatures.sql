-- Replace raw-hook header with a date/count-bound HMAC, so pg_net never queues the Vault secret.
create or replace function holiday_host_automation.queue_owner_reminder()
returns bigint language plpgsql security invoker set search_path = '' as $$
declare token text; payload jsonb; signature text;
begin
 select decrypted_secret into token from vault.decrypted_secrets where name='holiday_host_daily_reminder_hook';
 if token is null then raise exception 'Reminder hook secret is missing'; end if;
 payload := holiday_host_automation.reminder_counts();
 signature := encode(extensions.hmac(concat_ws('|',payload->>'date',payload->>'newLeads',payload->>'followups',payload->>'payments',payload->>'missingPaymentDates',payload->>'documents'),token,'sha256'),'hex');
 return net.http_post(url:='https://holiday-host-crm.holidayhost07.workers.dev/api/internal/owner-reminder',
 headers:=jsonb_build_object('Content-Type','application/json','x-holiday-host-reminder-signature',signature),
 body:=payload, timeout_milliseconds:=10000);
end;
$$;
revoke all on function holiday_host_automation.queue_owner_reminder() from public, anon, authenticated;
