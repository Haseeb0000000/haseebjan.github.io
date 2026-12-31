import test from 'node:test';
import assert from 'node:assert/strict';
import {tripSchedule,quoteDesk,hotelRateComparison,monthlyCashActivity} from '../public/commercial-domain.mjs';
import {itineraryRevision} from '../public/sales-domain.mjs';
test('trip outline calculates dates across months without changing the itinerary',()=>{
 const p={days:[{title:'Arrival',description:'Pickup'},{title:'Departure',description:''}]};
 const s=tripSchedule(p,{start:'2027-01-31',durationDays:3});
 assert.equal(s.end,'2027-02-01');assert.equal(s.nights,1);assert.equal(s.complete,1);assert.equal(s.durationMismatch,true);
 assert.equal(tripSchedule(p,{}).days[0].date,'');
});
test('ready itinerary unchanged by JSON object key order retains version',()=>{
 const old={id:'i',reviewStatus:'Ready to share',version:2,days:[{title:'Arrival',description:'Pickup',place:'Srinagar'}]};
 assert.equal(itineraryRevision(old,{...old,days:[{place:'Srinagar',title:'Arrival',description:'Pickup'}]}).id,'i');
 assert.equal(itineraryRevision(old,{...old,days:[{...old.days[0],description:'Changed'}]}).id,undefined);
});
test('quotation expiry applies only to draft or sent and counts alternatives individually',()=>{
 const q={items:[{label:'Stay',qty:1,rate:1000}],margin:0,tax:0,discount:0,validUntil:'2027-01-01'};
 const r=quoteDesk([{...q,status:'Sent'},{...q,status:'Accepted'},{...q,status:'Draft',validUntil:'2027-01-03'}],'2027-01-02');
 assert.equal(r.expired,1);assert.equal(r.accepted,1);assert.equal(r.awaiting,0);assert.equal(r.drafts,1);
});
test('hotel comparison honors exclusive check-out and checked seasonal coverage',()=>{
 const band={category:'Deluxe',meal:'MAP',unit:'Room/night',start:'2027-01-01',end:'2027-01-02',rate:5000,checked:true,confirmedOn:'2026-12-01'};
 const s={id:'h',name:'Test hotel',type:'Hotel',location:'Srinagar',rateBands:[band]};
 const r=hotelRateComparison([s],{arrival:'2027-01-01',departure:'2027-01-03',rooms:2,now:'2026-12-31'});
 assert.equal(r[0].total,20000);assert.equal(r[0].nights,2);
 assert.equal(hotelRateComparison([s],{arrival:'2027-01-01',departure:'2027-01-04',rooms:1,now:'2026-12-31'})[0].total,null);
 assert.throws(()=>hotelRateComparison([s],{arrival:'2027-01-03',departure:'2027-01-01',rooms:1,now:'2026-12-31'}));
});
test('monthly cash excludes pending and voided records, excludes opening balance and avoids double counting cost',()=>{
 const row={date:'2027-01-01',status:'Verified',amount:100};const r=monthlyCashActivity({payments:[{...row,kind:'Customer receipt'},{...row,kind:'Customer refund',amount:10},{...row,kind:'Supplier payment',amount:20},{...row,kind:'Customer receipt',status:'Pending'},{...row,kind:'Customer receipt',date:'2027-02-01'}],accounting:[{...row,status:'Recorded',kind:'Supplier bill',amount:40}],bookings:[{paid:900}]},'2027-01');
 assert.equal(r.netLedger,70);assert.equal(r.billed,40);assert.equal(r.ledger.length,3);
});
