import {canAccess} from './access.mjs';
import {leadFacts,itineraryKind} from './sales-domain.mjs';

// Derive a suggested action from recorded work, never modify a lead stage.
export function leadDesk(lead,data,member,now){
 const can=(module,write=false)=>canAccess(member,module,write);
 const linked=(type,module=testModule(type))=>can(module)?(data[type]||[]).filter(x=>x.enquiryId===lead.id):[];
 const plans=linked('documents','itineraries').filter(x=>x.recordType===itineraryKind);
 const quotes=linked('quotes'),bookings=linked('bookings'),tasks=linked('tasks');
 const notes=linked('interactions','enquiries').sort((a,b)=>String(b.date).localeCompare(String(a.date)));
 const f=leadFacts(lead,{interactions:notes,tasks},now);
 const newest=rows=>[...rows].sort((a,b)=>String(b.updatedAt||b.createdAt||'').localeCompare(String(a.updatedAt||a.createdAt||'')))[0];
 const active=newest(bookings.filter(b=>!['Cancelled','Completed'].includes(b.status)));
 const accepted=newest(quotes.filter(q=>q.status==='Accepted'&&!bookings.some(b=>b.quoteId===q.id&&b.status!=='Cancelled')));
 const quote=newest(quotes.filter(q=>!['Declined','Rejected','Expired','Cancelled'].includes(q.status)));
 const plan=newest(plans);
 let next=null;
 const set=(label,action,id=lead.id)=>{next={label,action,id};};
 if(active)set('Open booking','booking',active.id);
 else if(lead.stage==='Lost / postponed'||lead.stage==='Booked'){}
 else if(accepted&&can('bookings',true))set('Create booking','book-quote',accepted.id);
 else if(quote&&quote.status==='Accepted')set('Review accepted quotation','print-quote',quote.id);
 else if(quote?.status==='Sent'&&can('tasks',true))set('Schedule follow-up','followup');
 else if(quote)set('Review quotation',can('quotes',true)?'edit-quote':'print-quote',quote.id);
 else if(plan&&plan.reviewStatus==='Ready to share'&&can('quotes',true))set('Prepare quotation','quote-plan',plan.id);
 else if(plan)set('Review itinerary',can('itineraries',true)?'edit-itinerary':'preview',plan.id);
 else if(f.needsReply&&can('enquiries',true))set('Prepare reply','message');
 else if(f.qualified<5&&can('enquiries',true))set('Complete travel brief','edit-lead');
 else if(can('itineraries',true))set('Create itinerary','new-itinerary');
 else if(can('tasks',true))set('Schedule follow-up','followup');
 return {plans,quotes,bookings,tasks,notes,f,next};
}
function testModule(type){return type;}
