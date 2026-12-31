// Owner accounting with explicit tax values; never assumes a tax rate or makes payments.
const units=value=>Math.round(Number(value)*100);
const moneyValue=value=>Number.isFinite(Number(value))&&Number(value)>=0&&Number(value)<=100000000&&Math.abs(Number(value)*100-units(value))<0.00001;
const dateOkay=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&!isNaN(Date.parse(value+'T00:00:00Z'))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;
export const costKinds=['Supplier bill','Trip expense','Business overhead'];
export const categories=['Accommodation','Transport','Meals','Activities','Guide','Permits','Office','Marketing','Other'];
export function draftTotals(r){
 const keys=['taxable','cgst','sgst','igst','otherTax'];
 for(const k of keys)if(r[k]===''||r[k]===undefined||r[k]===null||!moneyValue(r[k]))throw Error('Enter valid amounts (two decimal places) in all invoice fields; use zero where not applicable.');
 if(units(r.igst)>0&&(units(r.cgst)>0||units(r.sgst)>0))throw Error('Review the tax breakdown: do not combine IGST with CGST/SGST on this worksheet.');
 const subtotal=units(r.taxable),tax=keys.slice(1).reduce((n,k)=>n+units(r[k]),0);
 return {subtotal:subtotal/100,tax:tax/100,total:(subtotal+tax)/100};
}
export function validateAccounting(r){
 const requireText=(key,max=200)=>{if(typeof r[key]!=='string'||!r[key].trim()||r[key].length>max)throw Error('Enter '+key+' (up to '+max+' characters).');};
 if(![...costKinds,'Invoice draft'].includes(r.kind))throw Error('Choose an accounting record type.');
 if(!dateOkay(r.date))throw Error('Enter a valid record date.');
 if(r.due&&(!dateOkay(r.due)||r.due<r.date))throw Error('Due date must be on or after the record date.');
 if(r.kind==='Invoice draft'){
  if(!['Draft','Issued'].includes(r.status))throw Error('Choose Draft or Issued.');
  requireText('bookingId');requireText('title');draftTotals(r);
  for(const k of ['customerGstin','placeOfSupply','sac','registeredName','registeredGstin','registeredAddress','gstStateCode','customerName','customerAddress','customerStateCode','supplyStateCode','invoiceNumber'])if(r[k]!==undefined&&typeof r[k]!=='string')throw Error('Check invoice details.');
  if(r.status==='Issued')validateInvoiceIssue(r);
 }else{
  if(!['Recorded','Voided'].includes(r.status))throw Error('Choose Recorded or Voided.');
  if(r.status==='Voided')requireText('notes',5000);
  requireText('title');requireText('reference');if(!moneyValue(r.amount)||units(r.amount)<=0)throw Error('Enter a positive cost amount with up to two decimals.');
  if(!categories.includes(r.category))throw Error('Choose a cost category.');
  if(r.kind!=='Business overhead')requireText('bookingId');
  if(r.kind==='Business overhead'&&r.bookingId)throw Error('Business overhead must not be assigned to a booking; use Trip expense instead.');
  if(r.kind==='Supplier bill')requireText('supplierId');
 }
 return r;
}
export function accountingReport(data){
 const costs=(data.accounting||[]).filter(r=>costKinds.includes(r.kind)&&r.status==='Recorded');
 const paymentRows=(data.payments||[]).filter(r=>r.kind==='Supplier payment'&&r.status==='Verified');
 const groups=new Map();
 const get=(bookingId,supplierId)=>{const key=JSON.stringify([bookingId,supplierId||'']);if(!groups.has(key))groups.set(key,{bookingId,supplierId:supplierId||'',billed:0,paid:0});return groups.get(key)};
 for(const r of costs.filter(r=>r.kind==='Supplier bill'))get(r.bookingId,r.supplierId).billed+=units(r.amount);
 for(const p of paymentRows)get(p.bookingId,p.supplierId).paid+=units(p.amount);
 const supplierBalances=[...groups.values()].map(r=>({...r,billed:r.billed/100,paid:r.paid/100,outstanding:Math.max(0,r.billed-r.paid)/100,unallocated:Math.max(0,r.paid-r.billed)/100}));
 const bookings=(data.bookings||[]).filter(b=>b.status!=='Cancelled').map(b=>{
  const rows=costs.filter(r=>r.bookingId===b.id),bills=rows.filter(r=>r.kind==='Supplier bill').reduce((n,r)=>n+units(r.amount),0),expenses=rows.filter(r=>r.kind==='Trip expense').reduce((n,r)=>n+units(r.amount),0),verifiedPaid=paymentRows.filter(p=>p.bookingId===b.id).reduce((n,p)=>n+units(p.amount),0);
  const unmatched=supplierBalances.filter(r=>r.bookingId===b.id).reduce((n,r)=>n+units(r.unallocated),0);
  // Cash amounts not matched to recorded supplier bills are shown separately, not treated as a second cost.
  const total=units(b.total),cost=bills+expenses;return {id:b.id,enquiryId:b.enquiryId,status:b.status,total:total/100,bills:bills/100,expenses:expenses/100,recordedCost:cost/100,verifiedPaid:verifiedPaid/100,unmatched:unmatched/100,contribution:rows.length?(total-cost)/100:null,margin:rows.length&&total>0?(total-cost)/total*100:null};
 });
 return {bookings,supplierBalances,overhead:costs.filter(r=>r.kind==='Business overhead').reduce((n,r)=>n+units(r.amount),0)/100,recordedCosts:costs.reduce((n,r)=>n+units(r.amount),0)/100};
}

// Format checks only: this does not verify registration or establish any tax treatment.
export function gstSetupIssues(s={}){
 const issues=[],gstin=String(s.gstin||'').trim().toUpperCase(),state=String(s.gstStateCode||'').trim();
 if(!String(s.legalName||'').trim())issues.push('Registered legal name');
 if(!String(s.billingAddress||'').trim())issues.push('Registered billing address');
 if(!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[A-Z0-9]$/.test(gstin))issues.push('GSTIN format');
 if(!/^\d{2}$/.test(state)||gstin.slice(0,2)!==state)issues.push('Matching GST state code');
 return issues;
}

// This is a single-service invoice. The owner supplies the next number in the
// business's existing official series and confirms whether e-invoicing applies.
export function validateInvoiceIssue(r,settings){
 const need=(key,max=500)=>{if(typeof r[key]!=='string'||!r[key].trim()||r[key].length>max)throw Error('Complete '+key+' before issuing.');};
 if(r.training===true)throw Error('Training records cannot issue a tax invoice.');
 if(r.status!=='Issued'||r.kind!=='Invoice draft')throw Error('Choose an invoice to issue.');
 if(!/^[A-Za-z0-9/-]{1,16}$/.test(r.invoiceNumber||''))throw Error('Enter the next invoice number in your official series (1–16 letters, digits, / or -).');
 for(const k of ['registeredName','registeredAddress','customerName','customerAddress','placeOfSupply','sac','customerStateCode','supplyStateCode'])need(k);
 if(gstSetupIssues({legalName:r.registeredName,billingAddress:r.registeredAddress,gstin:r.registeredGstin,gstStateCode:r.gstStateCode}).length)throw Error('Complete valid registered business details.');
 if(settings&&(gstSetupIssues(settings).length||settings.legalName!==r.registeredName||settings.billingAddress!==r.registeredAddress||settings.gstin.trim().toUpperCase()!==r.registeredGstin||settings.gstStateCode!==r.gstStateCode))throw Error('Invoice registration must match the saved GST settings.');
 if(!/^\d{2}$/.test(r.customerStateCode)||!/^\d{2}$/.test(r.supplyStateCode)||!/^\d{4,8}$/.test(r.sac))throw Error('Enter valid state codes and SAC.');
 if(r.customerGstin&&(!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[A-Z0-9]$/.test(r.customerGstin)||!r.customerGstin.startsWith(r.customerStateCode)))throw Error('Customer GSTIN must match the customer state code.');
 if(!['Yes','No'].includes(r.reverseCharge))throw Error('Confirm whether reverse charge applies.');
 if(r.issueConfirmed!==true||r.eInvoiceNotRequired!==true)throw Error('Confirm the tax treatment, numbering and e-invoice applicability before issuing.');
 const totals=draftTotals(r);for(const tax of ['cgst','sgst','igst']){const rate=r[tax+'Rate'];if(typeof rate!=='number'||!Number.isFinite(rate)||rate<0||rate>100||Math.abs(rate*100-Math.round(rate*100))>0.00001||Math.abs(units(r[tax])-Math.round(Number(r.taxable)*rate))>0)throw Error('Enter reviewed GST rates matching the tax amounts.');}
 if(Number(r.otherTax)!==0)throw Error('Other tax requires a specialist invoice.');
 if(totals.subtotal<=0||totals.total<=0)throw Error('Invoice value must be positive.');
 if(r.supplyStateCode===r.gstStateCode&&Number(r.igst)!==0||r.supplyStateCode!==r.gstStateCode&&(Number(r.cgst)!==0||Number(r.sgst)!==0))throw Error('Review the place of supply and tax components.');
 if(Number(r.cgst)!==Number(r.sgst))throw Error('CGST and SGST / UTGST amounts must match for this invoice type.');
 return totals;
}
