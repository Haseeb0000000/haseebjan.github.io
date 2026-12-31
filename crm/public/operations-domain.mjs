// Travel operations use the existing CRM operations records; no new database table.
export const checklistTemplates=[
 ['arrival','Confirm arrival / flight details','Travel details'],
 ['hotel','Confirm hotel and room allocation','Hotel'],
 ['pickup','Assign airport pickup and driver','Airport pickup'],
 ['services','Confirm transport and additional services','Travel details'],
 ['balance','Check final balance before arrival','Other'],
 ['documents','Review itinerary and required travel documents','Travel details'],
 ['handover','Review and share final travel vouchers','Travel details']
];
export const checklistKey=r=>checklistTemplates.find(([key,title])=>r.checklistKey===key||r.title===title)?.[0]||'';
export const hotelKinds=['Hotel','Houseboat','Room allocation'];
export const transportKinds=['Airport pickup','Vehicle'];
const readyBooking=b=>b&&['Confirmed','Travelling','Completed'].includes(b.status);
const completed=r=>['Confirmed','Completed'].includes(r.status);
const t=r=>typeof r==='string'?r.trim():'';
export function checklistItems(booking,ops,today){
 if(!booking||['Cancelled','Completed'].includes(booking.status))return [];
 return checklistTemplates.filter(([key])=>!ops.some(r=>r.bookingId===booking.id&&checklistKey(r)===key)).map(([key,title,kind])=>({bookingId:booking.id,checklistKey:key,title,kind,due:booking.start||today,status:'To arrange',confirmation:'',assignee:'',supplierId:'',notes:''}));
}
export function tripReadiness(booking,ops){
 const rows=ops.filter(x=>x.bookingId===booking?.id),checks=checklistTemplates.map(([key,title])=>{const matches=rows.filter(r=>checklistKey(r)===key);return {key,title,state:matches.some(r=>r.status==='Issue')?'Issue':matches.length&&matches.every(completed)?'Done':matches.length?'Open':'Missing'}});
 const arrangements=rows.filter(x=>!checklistKey(x)),issues=rows.filter(r=>r.status==='Issue').length;
 return {checks,done:checks.filter(x=>x.state==='Done').length,total:checks.length,issues,openArrangements:arrangements.filter(x=>!completed(x)).length};
}
export const voucherFields=['serviceDate','serviceEnd','serviceTime','propertyName','propertyAddress','roomType','roomCount','mealPlan','pickupPoint','dropPoint','driverName','driverPhone','vehicleType','vehicleNumber','serviceName','customerInstructions'];
export function validateServiceDetails(r){
 for(const key of voucherFields)if(r[key]!==undefined&&(typeof r[key]!=='string'||r[key].length>(key==='customerInstructions'?3000:300)))throw Error('Check the customer voucher details.');
 for(const k of ['serviceDate','serviceEnd'])if(r[k]){const value=r[k],d=new Date(value+'T12:00:00Z');if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==value)throw Error('Enter valid service dates.');}
 if(r.serviceDate&&r.serviceEnd&&r.serviceEnd<=r.serviceDate)throw Error('Hotel check-out must be after check-in.');
 if(r.dueTime&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(r.dueTime))throw Error('Enter a valid deadline time.');
 if(r.serviceEndTime&&(!/^([01]\d|2[0-3]):[0-5]\d$/.test(r.serviceEndTime)||!r.serviceTime||r.serviceEndTime<=r.serviceTime))throw Error('Vehicle end time must be after pickup time on the same day.');
 if(r.serviceTime&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(r.serviceTime))throw Error('Enter a valid service time.');
 if(r.roomCount&&(!/^\d+$/.test(r.roomCount)||Number(r.roomCount)<1||Number(r.roomCount)>100))throw Error('Enter between 1 and 100 rooms.');
 if(r.driverPhone&&!/^\+?[0-9 ()-]{7,25}$/.test(r.driverPhone))throw Error('Enter a valid driver contact number.');
 if(r.checklistKey&&!checklistTemplates.some(([key])=>key===r.checklistKey))throw Error('Unknown checklist item.');
 return r;
}
export function voucherReadiness(r,b,lead){
 const missing=[];
 if(!r||checklistKey(r))return {ready:false,missing:['Select a separate service arrangement, not a checklist item.']};
 if(!readyBooking(b)||r.bookingId!==b.id)missing.push('a confirmed booking');
 if(!lead||lead.id!==b?.enquiryId||!t(lead.name))missing.push('guest details');
 if(!completed(r)||!t(r.confirmation))missing.push('supplier confirmation and reference');
 if(!t(r.serviceDate))missing.push('service date');
 if(hotelKinds.includes(r.kind)){for(const [key,label]of [['propertyName','hotel / property name'],['propertyAddress','property address'],['serviceEnd','check-out date'],['roomType','room category'],['roomCount','room count'],['mealPlan','meal plan']])if(!t(r[key]))missing.push(label);}
 else if(transportKinds.includes(r.kind)){for(const [key,label]of [['serviceTime','pickup time'],['pickupPoint','pickup point'],['dropPoint','drop-off point'],['driverName','driver name'],['driverPhone','driver contact'],['vehicleType','vehicle type'],['vehicleNumber','vehicle registration']])if(!t(r[key]))missing.push(label);}
 else if(!t(r.serviceName))missing.push('customer-facing service name');
 try{validateServiceDetails(r)}catch(err){missing.push(err.message);}
 return {ready:!missing.length,missing};
}
export function voucherSnapshot(r,b,lead){
 const result=voucherReadiness(r,b,lead);if(!result.ready)throw Error('Complete: '+result.missing.join(', ')+'.');
 const fields=hotelKinds.includes(r.kind)?['propertyName','propertyAddress','serviceDate','serviceEnd','roomType','roomCount','mealPlan']:transportKinds.includes(r.kind)?['serviceDate','serviceTime','pickupPoint','dropPoint','driverName','driverPhone','vehicleType','vehicleNumber']:['serviceName','serviceDate','serviceTime'];
 return {kind:hotelKinds.includes(r.kind)?'Hotel accommodation':transportKinds.includes(r.kind)?(r.kind==='Airport pickup'?'Airport transfer':'Transport service'):'Travel service',
 guest:lead.name,travellers:lead.travellers,destination:lead.destination,reference:r.confirmation,details:Object.fromEntries(fields.map(k=>[k,t(r[k])])),instructions:t(r.customerInstructions),completed:r.status==='Completed'||b.status==='Completed'};
}
