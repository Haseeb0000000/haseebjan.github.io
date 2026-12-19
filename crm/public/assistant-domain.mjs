import {briefing,money,quoteTotals,today} from './domain.mjs';

export const recordTasks=new Set(['summary','briefing','quote-review','hotel-compare']);
export function recordDraft(data,action,enquiryId=''){
 const leads=data.enquiries.filter(e=>!enquiryId||e.id===enquiryId);
 const person=id=>data.enquiries.find(e=>e.id===id)?.name||'Unlinked enquiry';
 const heading='RECORD-BASED CHECK · '+today()+'\nCalculated from your workspace; no AI request is made.\n\n';
 if(action==='briefing'){
  const b=briefing(data);
  return heading+`${b.newEnquiries.length} new enquiries\n${b.followups.length} follow-ups due\n${money(b.outstanding)} balance to collect\n\nNext steps:\n`+(b.followups.map(t=>'• '+t.title+' — '+person(t.enquiryId)).join('\n')||'No overdue tasks.')+'\n\nUpcoming arrivals:\n'+(b.arrivals.map(b=>`${b.start} — ${person(b.enquiryId)} · ${b.status}`).join('\n')||'No upcoming arrivals.');
 }
 if(action==='quote-review')return heading+(data.quotes.filter(q=>!enquiryId||q.enquiryId===enquiryId).map(q=>{
  const gaps=[!q.validUntil&&'Add a validity date.',q.validUntil&&q.validUntil<today()&&'The validity date has passed.',!q.notes?.trim()&&'Add customer-facing inclusions, exclusions and terms.'].filter(Boolean);
  return `${q.title} · ${q.status} · ${money(quoteTotals(q).total)}\n${gaps.join('\n')||'Basic fields are complete. Review supplier rates and terms before sharing.'}`;
 }).join('\n\n')||'No quotations recorded for this selection.');
 if(action==='hotel-compare')return heading+(data.suppliers.filter(s=>['Hotel','Houseboat'].includes(s.type)).map(s=>`${s.name} · ${s.location||'Location missing'}\nRate: ${s.rate||'Not recorded'}\nValidity: ${s.validUntil||'Not recorded'} · ${!s.verified?'Not checked directly':s.validUntil<today()?'Expired rate':'Checked rate'}\nHeating: ${s.heating||'To confirm'} · Meals: ${s.mealPlan||'To confirm'}\nFacilities: ${s.facilities||'To confirm'}`).join('\n\n')||'No hotel or houseboat suppliers recorded.');
 return heading+(leads.map(e=>`${e.name}\n${e.destination} · ${e.travellers} travellers · ${e.start||'Dates to discuss'}\nStage: ${e.stage}\nBudget: ${e.budget||'To discuss'}\nNotes: ${e.notes||'None recorded'}\nNext steps: ${data.tasks.filter(t=>t.enquiryId===e.id&&!t.done).map(t=>t.title).join('; ')||'Set a follow-up'}`).join('\n\n')||'No enquiries recorded.');
}
