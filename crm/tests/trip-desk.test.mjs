import test from 'node:test';
import assert from 'node:assert/strict';
import {missingTripDrafts,checklistDeadline,stableOperationId,tripDeskSnapshot,supplierRequest,combinedVoucherSnapshots} from '../public/trip-desk-domain.mjs';
import {validateRecord} from '../public/domain.mjs';
import {blankWorkspace} from '../public/features-domain.mjs';
const b={id:'booking-1',quoteId:'q',enquiryId:'l',start:'2027-01-05',end:'2027-01-10',status:'Pending confirmation',total:50000,paid:10000,assignee:'Example employee',servicePlan:'both'};
const lead={id:'l',name:'Sample guest',travellers:2,assignee:'Lead employee'};
const q={id:'q',enquiryId:'l',status:'Accepted',hotelOption:'Deluxe',roomOption:'Double sharing',mealOption:'MAP',transportOption:'Sedan',extrasOption:'Shikara ride (Included); Gondola (Optional); Unmarked activity'};
test('new booking drafts require review and use only required services and explicitly included extras',()=>{
 const rows=missingTripDrafts(b,q,lead,[],'2026-12-31');
 assert.equal(rows.length,10);assert.equal(rows.filter(r=>r.checklistKey).length,7);
 assert.equal(rows.filter(r=>r.kind==='Activity').length,1);
 assert.equal(rows.find(r=>r.kind==='Activity').serviceName,'Shikara ride');
 assert.ok(rows.every(r=>r.status==='To arrange'&&!r.confirmation&&r.assignee===b.assignee));for(const r of rows)validateRecord('operations',r);
 assert.equal(rows.find(r=>r.autoKey==='service:hotel').mealPlan,'MAP');
 assert.equal(rows.find(r=>r.checklistKey==='hotel').due,'2026-12-29');
});
test('draft creation is repeatable and preserves actual existing service arrangements',()=>{
 const rows=missingTripDrafts(b,q,lead,[],'2026-12-31');
 assert.deepEqual(missingTripDrafts(b,q,lead,rows,'2026-12-31'),[]);
 const partial=[{bookingId:b.id,kind:'Hotel',title:'Actual property',status:'Confirmed',confirmation:'REF'}];
 assert.ok(!missingTripDrafts(b,q,lead,partial,'2026-12-31').some(r=>r.autoKey==='service:hotel'));
 assert.equal(missingTripDrafts({...b,status:'Cancelled'},q,lead,[],'2026-12-31').length,0);
 assert.equal(missingTripDrafts(b,{...q,status:'Draft'},lead,[],'2026-12-31').length,7);
 assert.equal(missingTripDrafts(b,{...q,enquiryId:'other'},lead,[],'2026-12-31').length,7);
});
test('deterministic UUIDs protect retries and distinguish bookings and service keys',async()=>{
 const id=await stableOperationId(b.id,'check:hotel');assert.match(id,/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
 assert.equal(await stableOperationId(b.id,'check:hotel'),id);
 assert.notEqual(await stableOperationId('other','check:hotel'),id);
 assert.notEqual(await stableOperationId(b.id,'check:pickup'),id);
});
test('deadlines cross month boundaries, remain overdue and can be adjusted',()=>{assert.equal(checklistDeadline(b,'hotel','2026-12-31'),'2026-12-29');assert.equal(checklistDeadline(b,'hotel','2026-12-31',{hotel:1}),'2027-01-04');assert.throws(()=>checklistDeadline(b,'hotel','2026-12-31',{hotel:-1}));});
test('dashboard keeps financial ledger owner-only and draft requests exclude internal costs and private guest contact',()=>{
 const data={...blankWorkspace(),enquiries:[lead],bookings:[b],quotes:[q],operations:missingTripDrafts(b,q,lead,[],'2026-12-31')};
 assert.equal(tripDeskSnapshot(b,data,false,'2026-12-31').payment,null);
 assert.equal(tripDeskSnapshot(b,data,true,'2026-12-31').payment.balance,40000);
 assert.equal(tripDeskSnapshot(b,data,true,'2026-12-31').vouchers.length,0);
 assert.equal(combinedVoucherSnapshots(b,lead,data.operations).length,0);
 const msg=supplierRequest(b,{...lead,email:'secret@example.test'}, {...data.operations.find(r=>r.autoKey==='service:hotel'),notes:'private cost 1234'});
 assert.ok(msg.body.includes('MAP'));assert.ok(!msg.body.includes('private cost'));assert.ok(!msg.body.includes('secret@example.test'));
});
