import test from 'node:test';
import assert from 'node:assert/strict';
import {checklistItems,checklistKey,tripReadiness,voucherReadiness,voucherSnapshot,validateServiceDetails} from '../public/operations-domain.mjs';
import {renderVoucher} from '../public/operations-view.mjs';
import {validateExtended} from '../public/features-domain.mjs';
const booking={id:'b',enquiryId:'l',start:'2027-01-08',end:'2027-01-12',status:'Confirmed',total:40000,notes:'SECRET'};
const lead={id:'l',name:'Sample guest',travellers:3,destination:'Kashmir',phone:'SECRET',notes:'SECRET'};
const hotel={id:'h',bookingId:'b',kind:'Hotel',status:'Confirmed',confirmation:'SAMPLE-123',serviceDate:'2027-01-08',serviceEnd:'2027-01-12',propertyName:'Example hotel',propertyAddress:'Example area',roomType:'Deluxe',roomCount:'2',mealPlan:'Breakfast',customerInstructions:'Ask at reception.',notes:'SECRET',supplierId:'SECRET',assignee:'SECRET',rate:8000,title:'SECRET'};
const vehicle={id:'v',bookingId:'b',kind:'Airport pickup',status:'Confirmed',confirmation:'SAMPLE-T',serviceDate:'2027-01-08',serviceTime:'12:30',pickupPoint:'Airport terminal',dropPoint:'Example hotel',driverName:'Sample driver',driverPhone:'+91 0000000000',vehicleType:'Sample vehicle',vehicleNumber:'SAMPLE',customerInstructions:'Call driver on arrival.',notes:'SECRET',propertyName:'SECRET'};
const e=v=>String(v??'').replace(/[&<>"]/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[x]));
test('hotel voucher includes appropriate details but no internal information',()=>{
 const s=voucherSnapshot(hotel,booking,lead);assert.equal(s.details.roomCount,'2');assert.equal(s.details.serviceEnd,'2027-01-12');assert.ok(!JSON.stringify(s).includes('SECRET'));assert.ok(!JSON.stringify(s).includes('40000'));const html=renderVoucher(s,e);assert.match(html,/Hotel accommodation voucher/);assert.match(html,/Check-in/);assert.match(html,/Print \/ save PDF/);assert.ok(!html.includes('SECRET'));
});
test('transport voucher includes pickup and designated driver, excludes unrelated fields',()=>{
 const s=voucherSnapshot(vehicle,booking,lead);assert.equal(s.details.driverName,'Sample driver');assert.equal(s.details.vehicleNumber,'SAMPLE');assert.ok(!JSON.stringify(s).includes('SECRET'));assert.match(renderVoucher(s,e,{demo:true}),/SAMPLE ONLY — NOT VALID/);
});
test('unconfirmed bookings, missing service details, draft arrangements and other customers cannot issue a voucher',()=>{
 for(const [r,b,l]of [[hotel,{...booking,status:'Cancelled'},lead],[{...hotel,confirmation:''},booking,lead],[{...hotel,status:'Requested'},booking,lead],[{...vehicle,driverPhone:''},booking,lead],[hotel,booking,{...lead,id:'other'}],[{...hotel,bookingId:'other'},booking,lead]]){assert.equal(voucherReadiness(r,b,l).ready,false);assert.throws(()=>voucherSnapshot(r,b,l));}
});
test('checklist generation is scoped to one booking and detects legacy items and duplicates',()=>{
 const existing=[{bookingId:'b',title:'Confirm arrival / flight details',status:'Completed'},{bookingId:'other',checklistKey:'hotel',status:'Completed'}];
 const generated=checklistItems(booking,existing,'2027-01-01');assert.equal(generated.length,6);assert.ok(generated.every(r=>r.bookingId==='b'&&r.status==='To arrange'));assert.equal(checklistItems(booking,[...existing,...generated],'2027-01-01').length,0);assert.equal(checklistItems({...booking,status:'Cancelled'},[],'2027-01-01').length,0);
 assert.equal(tripReadiness(booking,[...existing,...generated]).done,1);assert.equal(tripReadiness(booking,[...existing,...generated,{bookingId:'b',status:'Issue'}]).issues,1);
 assert.equal(voucherReadiness({...hotel,checklistKey:'hotel'},booking,lead).ready,false);
});
test('service field validation rejects invalid dates, counts, times, contact or oversized text',()=>{
 for(const patch of [{serviceEnd:'2027-01-01'},{serviceDate:'2027-02-30'},{serviceTime:'25:60'},{roomCount:'101'},{driverPhone:'nonsense'},{customerInstructions:'a'.repeat(3001)},{checklistKey:'bogus'}])assert.throws(()=>validateExtended('operations',{...hotel,...patch}));
 assert.doesNotThrow(()=>validateServiceDetails(hotel));assert.doesNotThrow(()=>validateExtended('operations',{bookingId:'b',title:'Legacy',status:'Confirmed',confirmation:'LEGACY'}));
});
test('voucher content is escaped and sample watermark is printed',()=>{
 const html=renderVoucher(voucherSnapshot({...hotel,customerInstructions:'<script>bad()</script>'},booking,lead),e,{demo:true});
 assert.ok(!html.includes('<script>'));assert.ok(html.includes('&lt;script&gt;'));assert.ok(html.includes('SAMPLE ONLY'));
});
