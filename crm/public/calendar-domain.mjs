import {installmentBalances} from './booking-domain.mjs';
import {hotelKinds,transportKinds,checklistKey} from './operations-domain.mjs';
export const validClock=v=>typeof v==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v);
export const validCalendarDate=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T12:00:00Z'))&&new Date(v+'T12:00:00Z').toISOString().slice(0,10)===v;
export function addCalendarDays(date,count){const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+count);return d.toISOString().slice(0,10);}
export function weekDates(date){const d=new Date(date+'T12:00:00Z'),start=addCalendarDays(date,-((d.getUTCDay()+6)%7));return Array.from({length:7},(_,i)=>addCalendarDays(start,i));}
const clean=v=>String(v||'').trim();
const norm=v=>clean(v).toLowerCase();
const vehicleKey=v=>clean(v).toUpperCase().replace(/[^A-Z0-9]/g,'');
const minute=t=>Number(t.slice(0,2))*60+Number(t.slice(3));
const dateRange=(r,hotel)=>{const start=r.serviceDate;if(!validCalendarDate(start))return null;const end=validCalendarDate(r.serviceEnd)&&r.serviceEnd>start?r.serviceEnd:addCalendarDays(start,1);return {start,end,hotel};};
const overlaps=(a,b)=>a.start<b.end&&b.start<a.end;
export function scheduleConflicts(data){
 const bookings=new Map((data.bookings||[]).map(b=>[b.id,b]));
 const rows=(data.operations||[]).filter(r=>!checklistKey(r)&&r.status!=='Completed'&&bookings.has(r.bookingId)&&!['Cancelled','Completed'].includes(bookings.get(r.bookingId).status));
 const result=[];const groups=new Map();
 for(const r of rows){
  const hotel=hotelKinds.includes(r.kind),vehicle=transportKinds.includes(r.kind);if(!hotel&&!vehicle)continue;
  const range=dateRange(r,hotel);if(!range)continue;
  const supplier=(data.suppliers||[]).find(s=>s.id===r.supplierId);
  const key=hotel?'hotel:'+(r.supplierId||norm(r.propertyName)):('vehicle:'+vehicleKey(r.vehicleNumber));
  if(key.endsWith(':'))continue;
  const resource=hotel?(supplier?.name||r.propertyName||'Hotel supplier'):r.vehicleNumber;
  const list=groups.get(key)||[];list.push({row:r,range,resource,hotel});groups.set(key,list);
 }
 for(const list of groups.values())for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){
  const a=list[i],b=list[j];if(!overlaps(a.range,b.range))continue;
  const ra=a.row,rb=b.row;
  if(!a.hotel&&a.range.start===b.range.start&&a.range.end===addCalendarDays(a.range.start,1)&&b.range.end===addCalendarDays(b.range.start,1)&&validClock(ra.serviceTime)&&validClock(rb.serviceTime)&&validClock(ra.serviceEndTime)&&validClock(rb.serviceEndTime)&&minute(ra.serviceEndTime)>minute(ra.serviceTime)&&minute(rb.serviceEndTime)>minute(rb.serviceTime)&&(minute(ra.serviceEndTime)<=minute(rb.serviceTime)||minute(rb.serviceEndTime)<=minute(ra.serviceTime)))continue;
  result.push({ids:[ra.id,rb.id],type:a.hotel?'Hotel overlap':'Vehicle conflict',resource:a.resource,start:a.range.start>b.range.start?a.range.start:b.range.start,end:a.range.end<b.range.end?a.range.end:b.range.end,rooms:a.hotel?(Number(ra.roomCount)||0)+(Number(rb.roomCount)||0):null});
 }
 return result.sort((a,b)=>a.start.localeCompare(b.start));
}
export function operationalEvents(data,{payments=[],nowDate='',nowTime=''}={}){
 const events=[],leads=new Map((data.enquiries||[]).map(r=>[r.id,r])),bookings=new Map((data.bookings||[]).map(r=>[r.id,r]));
 const add=(type,source,kind,record,date,time='',extra={})=>{if(!validCalendarDate(date))return;const booking=source==='bookings'?record:bookings.get(record.bookingId),lead=leads.get(record.enquiryId||booking?.enquiryId);const assigned=clean(record.assignee)||clean(booking?.assignee)||clean(lead?.assignee);const overdue=!!extra.deadline&&!extra.completed&&(date<nowDate||date===nowDate&&validClock(time)&&validClock(nowTime)&&time<nowTime);events.push({id:source+':'+record.id+':'+kind,recordId:record.id,source,kind,type,date,time:validClock(time)?time:'',title:extra.title||record.title||type,enquiryId:record.enquiryId||booking?.enquiryId,bookingId:record.bookingId,customer:lead?.name||'',assignee:assigned,priority:record.priority||lead?.priority||'Normal',overdue,...extra});};
 for(const t of data.tasks||[])if(!t.done)add('Follow-up','tasks','deadline',t,t.due,t.dueTime,{deadline:true,movable:true,completable:true});
 for(const b of data.bookings||[])if(b.status!=='Cancelled'){add('Arrival','bookings','arrival',b,b.start,'',{title:'Trip arrival'});if(b.end)add('Departure','bookings','departure',b,b.end,'',{title:'Trip departure'});}
 for(const r of data.operations||[]){const b=bookings.get(r.bookingId);if(!b||b.status==='Cancelled'||r.status==='Completed')continue;
  if(r.due&&r.status!=='Confirmed')add('Arrangement','operations','deadline',r,r.due,r.dueTime,{deadline:true,movable:true,completable:!!checklistKey(r),title:r.title+' — deadline'});
  if(!checklistKey(r)&&r.serviceDate)add('Arrangement','operations','service',r,r.serviceDate,r.serviceTime,{title:r.title+' — service',endTime:r.serviceEndTime||'',serviceEnd:r.serviceEnd||''});
 }
 for(const r of data.documents||[])if(r.expiry&&r.recordType!=='travel-itinerary')add('Document','documents','expiry',r,r.expiry,'',{title:r.title+' expires',deadline:true});
 for(const b of payments){const plan=installmentBalances(b,Number(b.total)-Number(b.balance));if(plan.length){for(const i of plan.filter(i=>i.balance>0))add('Payment','bookings','payment-'+i.index,b,i.due,'',{title:'Payment instalment · '+i.label,deadline:true});}else if(b.due)add('Payment','bookings','payment',b,b.due,'',{title:'Balance payment review',deadline:true});}
 return events.sort((a,b)=>a.date.localeCompare(b.date)||(a.time||'00:00').localeCompare(b.time||'00:00')||a.title.localeCompare(b.title));
}
export function moveDeadline(record,event,date,time=event.time){
 if(!event.movable||!['tasks','operations'].includes(event.source)||event.kind!=='deadline'||record.id!==event.recordId||!validCalendarDate(date)||time&&!validClock(time))throw Error('Choose an editable deadline, valid date and time.');
 if(event.source==='tasks'&&record.done||event.source==='operations'&&['Confirmed','Completed'].includes(record.status))throw Error('This task is no longer open.');
 return {...record,due:date,dueTime:time||''};
}
