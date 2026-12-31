import {validateBookingDetails} from './booking-domain.mjs';
import {validateSupplierExtras} from './enhancements-domain.mjs';
import {extraTypes,validateExtended,paymentSummary,validDate} from './features-domain.mjs';
export const stages=['New','Contacted','Quote sent','Follow-up','Booked','Lost / postponed'];
export const money=n=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:0,maximumFractionDigits:2}).format(Number(n)||0);
export const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'});
// JSONB reorders object keys; compare commercial values rather than serialization order.
const quoteText=v=>String(v??'').replace(/\r\n?/g,'\n').trim();
const quoteNumber=v=>Number(v||0);
export function quoteChanged(a,b){
 const comparable=q=>({mode:q.markupMode==='fixed'?'fixed':'percent',fixed:q.markupMode==='fixed'?quoteNumber(q.markupAmount):0,text:['enquiryId','title','notes','validUntil','packageTier','hotelOption','roomOption','mealOption','transportOption','extrasOption'].map(k=>quoteText(q[k])),numbers:['margin','tax','discount'].map(k=>quoteNumber(q[k])),items:(q.items||[]).map(i=>[quoteText(i.label),quoteNumber(i.qty),quoteNumber(i.rate)])});
 return JSON.stringify(comparable(a))!==JSON.stringify(comparable(b));
}
export function quoteTotals(q){
 const items=q.items||[];let subtotal=0;
 for(const i of items){const qty=Number(i.qty),rate=Number(i.rate);if(!Number.isInteger(qty)||qty<1||qty>1000||!Number.isFinite(rate)||rate<0)throw Error('Enter valid quantities and prices.');subtotal+=Math.round(rate*100)*qty;}
 const margin=Number(q.margin||0),tax=Number(q.tax||0),discount=Math.round(Number(q.discount||0)*100);
 if(![margin,tax,discount].every(Number.isFinite)||margin<0||margin>100||tax<0||tax>100||discount<0)throw Error('Check margin, tax and discount.');
 if(q.markupMode!==undefined&&!['','percent','fixed'].includes(q.markupMode))throw Error('Choose a valid markup method.');const fixed=Number(q.markupAmount||0);if(q.markupMode==='fixed'&&(!Number.isFinite(fixed)||fixed<0||fixed>10000000))throw Error('Enter a valid fixed markup amount.');const markup=q.markupMode==='fixed'?Math.round(fixed*100):Math.round(subtotal*margin/100);if(discount>subtotal+markup)throw Error('Discount cannot exceed the package value.');
 const taxable=subtotal+markup-discount,taxAmount=Math.round(taxable*tax/100);
 return {cost:subtotal/100,markup:markup/100,discount:discount/100,tax:taxAmount/100,total:(taxable+taxAmount)/100,estimatedMargin:(markup-discount)/100};
}
export function validateRecord(type,row){
 if(!row||Array.isArray(row)||typeof row!=='object')throw Error('Send a record object.');
 if(extraTypes.includes(type))return validateExtended(type,row);
 const allowed=['enquiries','tasks','quotes','bookings','suppliers'];if(!allowed.includes(type))throw Error('Unknown record type.');
 if(type==='enquiries'){
  if(!String(row.name||'').trim())throw Error('A customer name is required.');
  if(row.stage==='Lost / postponed'&&!String(row.lostReason||'').trim())throw Error('Record why the lead was lost or postponed.');
  if(row.durationDays!==undefined&&row.durationDays!==''&&(!Number.isInteger(Number(row.durationDays))||Number(row.durationDays)<1||Number(row.durationDays)>30))throw Error('Trip duration must be between 1 and 30 days.');
  if(row.childCount!==undefined&&row.childCount!==''&&(!Number.isInteger(Number(row.childCount))||Number(row.childCount)<0||Number(row.childCount)>Number(row.travellers)))throw Error('Check the number of children.');
  if(row.marketingConsent===true&&!String(row.consentSource||'').trim())throw Error('Record how the customer gave marketing consent.');
  if(!stages.includes(row.stage))throw Error('Choose a valid enquiry stage.');
  if(!Number.isInteger(Number(row.travellers))||Number(row.travellers)<1||Number(row.travellers)>100)throw Error('Travellers must be between 1 and 100.');
 }
 if(type==='tasks'){if(!row.title||!row.due)throw Error('A follow-up needs a title and due date.');if(row.dueTime&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(row.dueTime))throw Error('Enter a valid scheduled time.');}
 if(type==='quotes'){if(row.packageTier!==undefined&&row.packageTier!==''&&!['Standard','Deluxe','Luxury'].includes(row.packageTier))throw Error('Choose a valid package tier.');for(const key of ['hotelOption','roomOption','mealOption','transportOption','extrasOption'])if(row[key]!==undefined&&(typeof row[key]!=='string'||row[key].length>1000))throw Error('Keep package option details under 1,000 characters.');if(!row.enquiryId||!row.title||!Array.isArray(row.items)||!row.items.length||row.items.some(i=>!String(i.label||'').trim()))throw Error('Choose an enquiry and name each cost item.');quoteTotals(row);if(!['Draft','Sent','Accepted','Declined'].includes(row.status))throw Error('Choose a valid quote status.');}
 if(type==='bookings'){validateBookingDetails(row);if(typeof row.suppliersConfirmed!=='boolean')throw Error('Choose whether suppliers are confirmed.');if(row.start&&row.end&&row.end<row.start)throw Error('The trip end must follow its start date.');if(!row.enquiryId||!row.quoteId)throw Error('A booking must link to an enquiry and quote.');if(!['Pending confirmation','Confirmed','Travelling','Completed','Cancelled'].includes(row.status))throw Error('Choose a valid booking status.');if(!Number.isFinite(Number(row.total))||Number(row.total)<0||!Number.isFinite(Number(row.paid))||Number(row.paid)<0||Number(row.paid)>Number(row.total))throw Error('Check the booking total and payment amount.');if(['Confirmed','Travelling','Completed'].includes(row.status)&&!row.suppliersConfirmed)throw Error('Confirm supplier arrangements before marking this booking confirmed.');}
 if(type==='suppliers')validateSupplierExtras(row);
 if(type==='suppliers'&&!String(row.name||'').trim())throw Error('A supplier name is required.');
 if(type==='suppliers'&&row.verified&&(!row.rate||!row.validUntil))throw Error('Add the checked rate and its validity date before marking it verified.');
 for(const key of ['name','title','phone','email','destination','trip','budget','source','notes','location','contact','rate'])if(row[key]!==undefined&&typeof row[key]!=='string')throw Error('Check the record fields.');
 for(const key of ['start','end','due','validUntil','paymentDue'])if(row[key]&&!validDate(row[key]))throw Error('Enter a valid date.');
 for(const v of Object.values(row))if(typeof v==='string'&&v.length>10000)throw Error('This text is too long.');
 return row;
}
export function briefing(data){const now=today();return {newEnquiries:data.enquiries.filter(e=>e.stage==='New'),followups:data.tasks.filter(t=>!t.done&&t.due<=now),arrivals:data.bookings.filter(b=>b.start>=now&&b.status!=='Cancelled').sort((a,b)=>a.start.localeCompare(b.start)).slice(0,5),outstanding:data.bookings.reduce((sum,b)=>sum+(b.status==='Cancelled'?0:paymentSummary(data.payments||[],b).balance),0)};}
export function aiContext(data,enquiryId){
 const selected=data.enquiries.filter(e=>!enquiryId||e.id===enquiryId);
 return {date:today(),enquiries:selected.map(e=>({id:e.id,destination:e.destination,start:e.start,travellers:e.travellers,budget:e.budget,trip:e.trip,durationDays:e.durationDays,travelType:e.travelType,childCount:e.childCount,hotelPreference:e.hotelPreference,interests:e.interests,stage:e.stage,notes:e.notes})),tasks:data.tasks.filter(t=>!enquiryId||t.enquiryId===enquiryId).map(t=>({title:t.title,due:t.due,done:t.done})),quotes:data.quotes.filter(q=>!enquiryId||q.enquiryId===enquiryId).map(q=>({title:q.title,status:q.status,items:q.items,total:quoteTotals(q).total})),bookings:data.bookings.filter(b=>!enquiryId||b.enquiryId===enquiryId).map(b=>({start:b.start,status:b.status,total:b.total,paid:b.paid,suppliersConfirmed:b.suppliersConfirmed}))};
}

