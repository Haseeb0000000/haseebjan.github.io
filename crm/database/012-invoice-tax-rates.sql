begin;
create function crm_private.check_invoice_rate() returns trigger language plpgsql security invoker set search_path='' as $$
declare k text; rate numeric;
begin
 if new.data->>'kind'<>'Invoice draft' or new.data->>'status'<>'Issued' then return new;end if;
 foreach k in array array['cgst','sgst','igst'] loop
  if jsonb_typeof(new.data->(k||'Rate')) is distinct from 'number' then raise exception 'CRM: Enter every reviewed GST rate.';end if;
  rate=(new.data->>(k||'Rate'))::numeric;
  if rate<0 or rate>100 or round(rate,2)<>rate or round((new.data->>'taxable')::numeric*rate/100,2)<>(new.data->>k)::numeric then
   raise exception 'CRM: Enter reviewed GST rates matching the tax amounts.';
  end if;
 end loop;
 return new;
end $$;
revoke all on function crm_private.check_invoice_rate() from public,anon,authenticated;
create trigger accounting_invoice_rate before insert or update on public.crm_accounting for each row execute function crm_private.check_invoice_rate();
commit;
