import {installmentBalances} from './booking-domain.mjs';
// Deterministic, record-based business tools. No provider or customer messaging here.
import {money,quoteTotals} from './domain.mjs';
import {paymentSummary,validDate} from './features-domain.mjs';
export function paymentDueRows(data,now){
 return (data.bookings||[]).filter(b=>!['Cancelled','Completed'].includes(b.status)).map(b=>({...b,balance:paymentSummary(data.payments||[],b).balance,due:installmentBalances(b,paymentSummary(data.payments||[],b).netReceived).find(i=>i.balance>0)?.due||b.paymentDue||''})).filter(b=>b.balance>0).map(b=>({...b,dueStatus:!validDate(b.due)?'No due date':b.due<now?'Overdue':b.due===now?'Due today':'Upcoming'})).sort((a,b)=>(a.due||'9999').localeCompare(b.due||'9999'));
}
export function reminderCounts(data,now){
 const due=paymentDueRows(data,now);
 return {followups:(data.tasks||[]).filter(t=>!t.done&&validDate(t.due)&&t.due<=now).length,newLeads:(data.enquiries||[]).filter(a=>a.stage==='New').length,payments:due.filter(b=>['Overdue','Due today'].includes(b.dueStatus)).length,missingPaymentDates:due.filter(b=>b.dueStatus==='No due date').length,documents:(data.documents||[]).filter(d=>d.recordType!=='travel-itinerary'&&d.status==='Requested').length};
}
export function tripProfit(data){
 return (data.bookings||[]).filter(b=>b.status!=='Cancelled').map(b=>{
 const quote=(data.quotes||[]).find(q=>q.id===b.quoteId&&q.status==='Accepted');
 const ledger=paymentSummary(data.payments||[],b);
 let estimate=null;try{if(quote){const q=quoteTotals(quote);estimate={cost:q.cost,tax:q.tax,margin:q.estimatedMargin};}}catch{}
 return {id:b.id,enquiryId:b.enquiryId,status:b.status,total:Number(b.total)||0,estimate,received:ledger.netReceived,supplierPaid:ledger.supplierPaid,balance:ledger.balance};
 });
}
export function employeeReport(data,now,month=''){
 const map=new Map(),row=name=>{const key=String(name||'').trim()||'Unassigned';if(!map.has(key))map.set(key,{name:key,leads:0,booked:0,openTasks:0,dueTasks:0,completedTasks:0});return map.get(key);};
 for(const e of data.enquiries||[]){if(month&&!String(e.createdAt||'').startsWith(month))continue;const r=row(e.assignee);r.leads++;if(e.stage==='Booked'||(data.bookings||[]).some(b=>b.enquiryId===e.id&&['Confirmed','Travelling','Completed'].includes(b.status)))r.booked++;}
 for(const t of data.tasks||[]){if(month&&!String(t.due||'').startsWith(month))continue;const r=row(t.assignee);if(t.done)r.completedTasks++;else {r.openTasks++;if(t.due&&t.due<=now)r.dueTasks++;}}
 return [...map.values()].sort((a,b)=>a.name.localeCompare(b.name));
}
export function loyaltyHistory(data,ids){
 const matches=new Set(ids);
 const completed=(data.bookings||[]).filter(b=>matches.has(b.enquiryId)&&b.status==='Completed');
 const referrals=(data.enquiries||[]).filter(e=>!matches.has(e.id)&&matches.has(e.referredBy));
 return {completed:completed.length,tier:completed.length>=3?'Loyal guest':completed.length>=1?'Returning guest':'New guest',referrals:referrals.length,converted:referrals.filter(e=>e.stage==='Booked'||(data.bookings||[]).some(b=>b.enquiryId===e.id&&['Confirmed','Travelling','Completed'].includes(b.status))).length};
}
export const standardTemplates=[
 {title:'First response',subject:'Your Holiday Host enquiry',body:'Hello {{name}}, thank you for contacting The Holiday Host about {{destination}}. We would be happy to help plan your trip. Please let us know your preferred dates and any details you would like us to consider.\n\nThe Holiday Host'},
 {title:'Follow-up',subject:'Following up on your travel plans',body:'Hello {{name}}, we are following up on your travel plans for {{destination}}. Is there anything you would like us to clarify or adjust?\n\nThe Holiday Host'},
 {title:'Quotation follow-up',subject:'Your travel quotation',body:'Hello {{name}}, do you have any questions about the quotation we prepared for your trip? We would be happy to review your requirements with you.\n\nThe Holiday Host'},
 {title:'Payment reminder',subject:'Booking payment reminder',body:'Hello {{name}}, our current records show an outstanding balance of {{balance}} for your booking. {{paymentDate}} Please contact us if you have already paid or need clarification.\n\nThe Holiday Host'},
 {title:'Document request',subject:'Travel documents for your trip',body:'Hello {{name}}, we are preparing your travel arrangements. Please contact us to confirm which outstanding documents or details are required and how to provide them securely. Please do not email sensitive identity documents without agreeing a secure method.\n\nThe Holiday Host'},
 {title:'Feedback request',subject:'How was your trip?',body:'Hello {{name}}, thank you for travelling with The Holiday Host. We would appreciate your honest feedback on your experience.\n\nThe Holiday Host'}
];
export function messageDraft(template,lead,booking,now){
 const values={name:lead?.name||'Guest',destination:lead?.destination||'your destination',balance:booking?money(booking.balance):'[verify balance]',paymentDate:booking?.due?(booking.installments?.length?'The next outstanding instalment is '+money(installmentBalances(booking,Number(booking.total)-Number(booking.balance)).find(i=>i.balance>0)?.balance||0)+' due '+booking.due+'.':'The recorded due date is '+booking.due+'.'):'Please contact us to confirm the payment date.'};
 return {subject:template.subject||template.title,body:String(template.body||'').replace(/\{\{(name|destination|balance|paymentDate)\}\}/g,(_,k)=>values[k])};
}
export function messageLinks(lead,draft){
 const phone=String(lead?.phone||'').replace(/\D/g,'');const international=phone.length===10?'91'+phone:phone;
 const email=String(lead?.email||'').trim();
 return {email:/^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(email)?'mailto:'+encodeURIComponent(email)+'?subject='+encodeURIComponent(draft.subject)+'&body='+encodeURIComponent(draft.body):'',whatsapp:/^\d{11,15}$/.test(international)?'https://wa.me/'+international+'?text='+encodeURIComponent(draft.body):''};
}
export function googleCalendarLink(event){
 if(!validDate(event.date))return '';
 const end=new Date(event.date+'T12:00:00Z');end.setUTCDate(end.getUTCDate()+1);
 // Generic operational subject only: no names, contact info or financial detail sent to Google.
 const title=event.type==='Arrival'?'Holiday Host — trip arrival':event.type==='Departure'?'Holiday Host — trip departure':event.type==='Payment'?'Holiday Host — payment review':event.type==='Document'?'Holiday Host — document review':event.type==='Arrangement'?'Holiday Host — arrangement review':'Holiday Host — follow-up';
 const timed=/^([01]\d|2[0-3]):[0-5]\d$/.test(event.time||'');const startAt=timed?new Date(event.date+'T'+event.time+':00+05:30'):null;const format=d=>d.toISOString().replace(/[-:]|\.\d{3}/g,'');const dates=timed?format(startAt)+'/'+format(new Date(startAt.getTime()+30*60000)):event.date.replaceAll('-','')+'/'+end.toISOString().slice(0,10).replaceAll('-','');
 return 'https://calendar.google.com/calendar/render?'+new URLSearchParams({action:'TEMPLATE',text:title,dates,details:'Open the private Holiday Host CRM to review the record.'}).toString();
}
