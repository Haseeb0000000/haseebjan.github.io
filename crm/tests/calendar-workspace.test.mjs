import {test} from 'node:test';
import assert from 'node:assert/strict';
import {operationalEvents,scheduleConflicts,moveDeadline,weekDates} from '../public/calendar-domain.mjs';
import {calendarIcs} from '../public/features-domain.mjs';
import {googleCalendarLink} from '../public/business-domain.mjs';
const lead={id:'l',name:'Training',assignee:'Asha',priority:'High'};
const booking={id:'b',enquiryId:'l',start:'2027-01-02',end:'2027-01-05',status:'Confirmed'};
const data={enquiries:[lead],bookings:[booking],tasks:[
{id:'t1',enquiryId:'l',title:'Call',due:'2027-01-02',dueTime:'09:00'},
{id:'t2',enquiryId:'l',title:'Reply',due:'2027-01-02',dueTime:'11:30',assignee:'Sam'},
{id:'t3',enquiryId:'l',title:'Completed',due:'2027-01-02',done:true}],
operations:[{id:'o',bookingId:'b',title:'Vehicle pickup',kind:'Vehicle',status:'To arrange',due:'2027-01-01',serviceDate:'2027-01-02',serviceTime:'08:30'}]};
test('busy day retains separate appointments, assignment, priority and overdue state',()=>{
const events=operationalEvents(data,{nowDate:'2027-01-02',nowTime:'10:00'});
const day=events.filter(e=>e.date==='2027-01-02');
assert.deepEqual(day.map(x=>x.time),['','08:30','09:00','11:30']);
assert.equal(day[2].assignee,'Asha');assert.equal(day[2].priority,'High');assert.equal(day[2].overdue,true);
assert.equal(day[3].assignee,'Sam');assert.equal(day[3].overdue,false);
assert.equal(day[1].overdue,false);assert.equal(day[1].movable,undefined);
assert.equal(events.find(e=>e.type==='Departure').date,'2027-01-05');
assert.equal(events.find(e=>e.kind==='deadline'&&e.source==='operations').overdue,true);
});
test('rescheduling preserves record fields and rejects confirmed or invalid dates',()=>{
const task=data.tasks[0],event=operationalEvents(data).find(x=>x.recordId===task.id);
assert.deepEqual(moveDeadline(task,event,'2027-01-03','14:00'),{...task,due:'2027-01-03',dueTime:'14:00'});
assert.throws(()=>moveDeadline(task,event,'2027-02-30','14:00'));
assert.throws(()=>moveDeadline(task,event,'2027-01-03','25:00'));
assert.throws(()=>moveDeadline({...task,done:true},event,'2027-01-03','14:00'));
const service=operationalEvents(data).find(x=>x.kind==='service');assert.throws(()=>moveDeadline(data.operations[0],service,'2027-01-03'));
});
const row=(id,extra)=>({id,bookingId:'b',status:'Confirmed',serviceDate:'2027-01-02',...extra});
test('hotel conflict warns for overlapping nights but not same-day checkout and check-in',()=>{
const a=row('a',{kind:'Hotel',propertyName:' Alpine Inn ',serviceEnd:'2027-01-04',roomCount:2});
const b=row('b',{kind:'Hotel',propertyName:'alpine inn',serviceEnd:'2027-01-03',roomCount:3});
const c=row('c',{kind:'Hotel',propertyName:'ALPINE INN',serviceDate:'2027-01-04',serviceEnd:'2027-01-05'});
const warnings=scheduleConflicts({...data,operations:[a,b,c]});
assert.equal(warnings.length,1);assert.equal(warnings[0].rooms,5);assert.equal(warnings[0].type,'Hotel overlap');
});
test('vehicle registration normalization and recorded time ranges avoid false warnings',()=>{
const a=row('a',{kind:'Vehicle',vehicleNumber:'JK 01-AB 1234',serviceTime:'09:00',serviceEndTime:'10:30'});
const b=row('b',{kind:'Airport pickup',vehicleNumber:'jk01ab1234',serviceTime:'10:30',serviceEndTime:'12:00'});
assert.equal(scheduleConflicts({...data,operations:[a,b]}).length,0);
assert.equal(scheduleConflicts({...data,operations:[a,{...b,serviceTime:'10:00'}]}).length,1);
assert.equal(scheduleConflicts({...data,operations:[a,{...b,serviceEndTime:''}]}).length,1);
assert.equal(scheduleConflicts({...data,operations:[a,{...b,status:'Completed',serviceEndTime:''}]}).length,0);
assert.equal(scheduleConflicts({...data,bookings:[{...booking,status:'Cancelled'}],operations:[a,b]}).length,0);
});
test('Monday-first week crosses year and timed export uses IST conversion',()=>{
assert.deepEqual(weekDates('2027-01-01'),['2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-01','2027-01-02','2027-01-03']);
const event={id:'x',type:'Follow-up',title:'Private note',date:'2027-01-02',time:'09:00'};
assert.match(calendarIcs([event]),/DTSTART:20270102T033000Z/);
const url=new URL(googleCalendarLink(event));assert.equal(url.searchParams.get('dates'),'20270102T033000Z/20270102T040000Z');assert.ok(!url.toString().includes('Private'));
});
