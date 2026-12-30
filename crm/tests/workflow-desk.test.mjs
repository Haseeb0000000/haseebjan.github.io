import test from 'node:test';
import assert from 'node:assert/strict';
import {leadDesk} from '../public/workflow-desk.mjs';
const l={id:'lead',stage:'New',phone:'123',start:'2027-01-01',travellers:2,budget:'30000',trip:'Honeymoon'};
const owner={role:'owner'};
const now='2026-12-30';
const base={documents:[],quotes:[],bookings:[],tasks:[],interactions:[]};
const plan={id:'p',enquiryId:l.id,recordType:'travel-itinerary',reviewStatus:'Ready to share'};
const quote={id:'q',enquiryId:l.id,status:'Accepted'};
test('new lead starts with a reply; ready itinerary offers quotation',()=>{
 assert.equal(leadDesk(l,base,owner,now).next.action,'message');
 assert.equal(leadDesk(l,{...base,documents:[plan]},owner,now).next.action,'quote-plan');
});
test('accepted quotation permits booking only when no active booking exists',()=>{
 const data={...base,quotes:[quote]};
 assert.equal(leadDesk(l,data,owner,now).next.action,'book-quote');
 assert.equal(leadDesk(l,{...data,bookings:[{id:'b',enquiryId:l.id,quoteId:'q',status:'Pending confirmation'}]},owner,now).next.action,'booking');
});
test('permission filtering hides related records from a limited staff member',()=>{
 const result=leadDesk(l,{...base,documents:[plan],quotes:[quote],bookings:[{id:'b',enquiryId:l.id}]},{role:'staff',permissions:{enquiries:'view'}},now);
 assert.deepEqual(result.plans,[]);assert.deepEqual(result.quotes,[]);assert.deepEqual(result.bookings,[]);assert.equal(result.next,null);
});
test('read-only quotation access offers review, not creating a booking',()=>{
 const result=leadDesk(l,{...base,quotes:[quote]},{role:'staff',permissions:{enquiries:'view',quotes:'view'}},now);
 assert.equal(result.next.action,'print-quote');
});
test('lost leads do not get sales prompts and unrelated records do not affect the next step',()=>{
 const result=leadDesk({...l,stage:'Lost / postponed'},{...base,quotes:[{...quote,enquiryId:'other'}]},owner,now);
 assert.equal(result.next,null);assert.deepEqual(result.quotes,[]);
});
