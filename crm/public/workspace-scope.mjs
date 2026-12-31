// Training records remain stored and auditable, but are never mixed into ordinary workspace totals.
const prefix=/^\s*(?:TRAINING(?:\s|[-—:]|$)|HOLIDAY HOST TEST\s*[-—:]\s*DO NOT CONTACT)/i;
export function isTrainingRecord(row={}){
 return row?.training===true||[row?.name,row?.title].some(v=>prefix.test(String(v||'')))||row?.name==='Example — winter itinerary';
}
export function scopedWorkspace(all,training=false){
 const ids=new Set();
 for(const [type,rows] of Object.entries(all))if(type!=='activity'&&type!=='settings')for(const row of rows||[])if(isTrainingRecord(row)&&row.id)ids.add(row.id);
 let changed=true;
 while(changed){changed=false;for(const [type,rows] of Object.entries(all))if(!['activity','settings'].includes(type))for(const row of rows||[]){if(!ids.has(row.id)&&[row.enquiryId,row.bookingId,row.quoteId,row.parentQuoteId].some(id=>id&&ids.has(id))){ids.add(row.id);changed=true;}}}
 return Object.fromEntries(Object.entries(all).map(([type,rows])=>[type,type==='settings'?rows:(rows||[]).filter(r=>type==='activity'?training===ids.has(r.recordId):training===Boolean(ids.has(r.id)||isTrainingRecord(r)))]));
}
export function workflowStage(type,row,lead,previous){
 if(!lead||['Booked','Lost / postponed'].includes(lead.stage))return '';
 if(type==='interactions'&&lead.stage==='New'&&!previous)return 'Contacted';
 if(type==='quotes'&&['Sent','Accepted'].includes(row.status)&&previous?.status!==row.status&&['New','Contacted'].includes(lead.stage))return 'Quote sent';
 if(type==='bookings'&&['Confirmed','Travelling','Completed'].includes(row.status)&&row.suppliersConfirmed===true)return 'Booked';
 return '';
}
