-- Owner-reviewed single-service GST invoices. Existing drafts remain drafts.
begin;
alter table public.crm_accounting drop constraint accounting_kind_status;
alter table public.crm_accounting add constraint accounting_kind_status check (
 coalesce((data->>'kind'='Invoice draft' and data->>'status' in ('Draft','Issued')) or
 (data->>'kind' in ('Supplier bill','Trip expense','Business overhead') and data->>'status' in ('Recorded','Voided') and (data->>'amount')::numeric>0),false));
create unique index crm_accounting_invoice_number_fy on public.crm_accounting(
 team_id, (case when substring(data->>'date',6,2)<'04' then substring(data->>'date',1,4)::int-1 else substring(data->>'date',1,4)::int end), lower(data->>'invoiceNumber'))
 where data->>'kind'='Invoice draft' and data->>'status'='Issued';
create function crm_private.check_invoice_issuance() returns trigger
 language plpgsql security invoker set search_path='' as $$
declare s jsonb; b jsonb; l jsonb; k text; n numeric; inv_date date; fy int;
begin
 if tg_op='UPDATE' and old.data->>'status'='Issued' then
  raise exception 'CRM: Issued invoices are locked. Handle corrections using a compliant credit or debit note outside this workflow.';
 end if;
 if new.data->>'kind'<>'Invoice draft' or new.data->>'status'<>'Issued' then return new; end if;
 if tg_op<>'UPDATE' then raise exception 'CRM: Save a draft before issuing.'; end if;
 if old.data->>'status'<>'Draft' or new.archived or coalesce(new.data->>'training','false')='true' then raise exception 'CRM: Only a genuine saved draft can be issued.'; end if;
 select data into s from public.crm_settings where team_id=new.team_id and not archived order by created_at limit 1;
 select data into b from public.crm_bookings where id::text=new.data->>'bookingId' and team_id=new.team_id and not archived;
 select data into l from public.crm_enquiries where id::text=b->>'enquiryId' and team_id=new.team_id and not archived;
 if b is null or l is null or b->>'status'='Cancelled' or coalesce(b->>'training','false')='true' or coalesce(l->>'training','false')='true' or coalesce(l->>'name','') ~* '^[[:space:]]*(TRAINING([[:space:]:—-]|$)|HOLIDAY HOST TEST)' or l->>'name'='Example — winter itinerary' then
  raise exception 'CRM: A genuine non-cancelled booking is required.';
 end if;
 if s is null or coalesce(s->>'gstin','') !~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[A-Z0-9]$' or coalesce(s->>'gstStateCode','')<>substring(s->>'gstin',1,2) or
   btrim(coalesce(s->>'legalName',''))='' or btrim(coalesce(s->>'billingAddress',''))='' or
   new.data->>'registeredGstin' is distinct from s->>'gstin' or new.data->>'registeredName' is distinct from s->>'legalName' or new.data->>'registeredAddress' is distinct from s->>'billingAddress' or new.data->>'gstStateCode' is distinct from s->>'gstStateCode' then
  raise exception 'CRM: Complete matching GST registration in business settings.';
 end if;
 foreach k in array array['title','customerName','customerAddress','placeOfSupply','sac','customerStateCode','supplyStateCode'] loop
  if btrim(coalesce(new.data->>k,''))='' or length(new.data->>k)>500 then raise exception 'CRM: Complete invoice customer, description and supply details.'; end if;
 end loop;
 if coalesce(new.data->>'invoiceNumber','') !~ '^[A-Za-z0-9/-]{1,16}$'
  or coalesce(new.data->>'date','') !~ '^\d{4}-\d{2}-\d{2}$' or coalesce(new.data->>'sac','') !~ '^[0-9]{4,8}$'
  or coalesce(new.data->>'customerStateCode','') !~ '^[0-9]{2}$' or coalesce(new.data->>'supplyStateCode','') !~ '^[0-9]{2}$'
  or coalesce(new.data->>'reverseCharge','') not in ('Yes','No')
  or new.data->'issueConfirmed' is distinct from 'true'::jsonb or new.data->'eInvoiceNotRequired' is distinct from 'true'::jsonb then
  raise exception 'CRM: Confirm invoice number, date, SAC, state codes, reverse charge and e-invoice applicability.';
 end if;
 if coalesce(new.data->>'customerGstin','')<>'' and (new.data->>'customerGstin' !~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[A-Z0-9]$' or substring(new.data->>'customerGstin',1,2)<>new.data->>'customerStateCode') then raise exception 'CRM: Check the customer GSTIN.';end if;
 inv_date=(new.data->>'date')::date;
 if inv_date>(now() at time zone 'Asia/Kolkata')::date then raise exception 'CRM: Invoice date cannot be in the future.';end if;
 fy=extract(year from inv_date)::int-case when extract(month from inv_date)<4 then 1 else 0 end;
 foreach k in array array['taxable','cgst','sgst','igst','otherTax'] loop
  if jsonb_typeof(new.data->k) is distinct from 'number' then raise exception 'CRM: Enter valid tax amounts.'; end if;
  n=(new.data->>k)::numeric;
  if n<0 or n>100000000 or round(n,2)<>n then raise exception 'CRM: Enter valid tax amounts.';end if;
 end loop;
 if (new.data->>'taxable')::numeric<=0 or (new.data->>'cgst')::numeric<>(new.data->>'sgst')::numeric
   or (new.data->>'otherTax')::numeric<>0
   or (new.data->>'supplyStateCode'=new.data->>'gstStateCode' and (new.data->>'igst')::numeric<>0)
   or (new.data->>'supplyStateCode'<>new.data->>'gstStateCode' and ((new.data->>'cgst')::numeric<>0 or (new.data->>'sgst')::numeric<>0)) then raise exception 'CRM: Review tax amounts and place of supply. Other tax requires a specialist invoice.'; end if;
 if exists(select 1 from public.crm_accounting a where a.team_id=new.team_id and a.data->>'status'='Issued' and lower(a.data->>'invoiceNumber')=lower(new.data->>'invoiceNumber') and (case when substring(a.data->>'date',6,2)<'04' then substring(a.data->>'date',1,4)::int-1 else substring(a.data->>'date',1,4)::int end)=fy) then
   raise exception 'CRM: This invoice number already exists in the financial year.';
 end if;
 new.data=new.data||jsonb_build_object('issuedAt',now());
 return new;
end $$;
revoke all on function crm_private.check_invoice_issuance() from public,anon,authenticated;
create trigger accounting_invoice_issuance before insert or update on public.crm_accounting for each row execute function crm_private.check_invoice_issuance();
commit;
