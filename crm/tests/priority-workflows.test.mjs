import test from 'node:test';
import assert from 'node:assert/strict';
import {parseIncomingEnquiry} from '../public/website-intake.mjs';
import {quoteChanged} from '../public/domain.mjs';
import {scopedWorkspace,workflowStage} from '../public/workspace-scope.mjs';
import {blankWorkspace,recommendedTasks} from '../public/features-domain.mjs';
import {gstSetupIssues} from '../public/accounting-domain.mjs';
test('status-only quotation saves are stable despite JSON key order',()=>{
 const a={items:[{label:'Hotel',qty:2,rate:5000}],status:'Sent'};
 assert.equal(quoteChanged(a,{...a,status:'Accepted',items:[{rate:5000,qty:2,label:'Hotel'}]}),false);
 assert.equal(quoteChanged(a,{...a,items:[{rate:5100,qty:2,label:'Hotel'}]}),true);
});
test('arbitrary pasted enquiries extract known facts only and preserve the original',()=>{
 const note='Name: Training Guest\nKashmir honeymoon for 2 adults and 1 child. 6 days, 12 January 2027. Budget ₹35000. 4-star hotel.';
 const r=parseIncomingEnquiry(note);
 assert.equal(r.name,'Training Guest');assert.equal(r.travellers,3);assert.equal(r.start,'2027-01-12');assert.equal(r.destination,'Kashmir');assert.equal(r.marketingConsent,false);assert.equal(r.notes,note);
 const u=parseIncomingEnquiry('Hello, interested in a trip sometime next month');
 assert.equal(u.name,'');assert.equal(u.start,'');assert.equal(u.travellers,'');
});
test('training partition follows lead, quote and booking links',()=>{
 const d=blankWorkspace();d.enquiries=[{id:'training',name:'TRAINING — Kashmir'},{id:'live',name:'Customer'}];d.quotes=[{id:'q',enquiryId:'training'}];d.bookings=[{id:'b',quoteId:'q'}];d.payments=[{id:'p',bookingId:'b'}];d.settings=[{id:'s'}];
 assert.equal(scopedWorkspace(d).enquiries[0].id,'live');assert.equal(scopedWorkspace(d).payments.length,0);assert.equal(scopedWorkspace(d,true).payments[0].id,'p');assert.equal(scopedWorkspace(d,true).settings.length,1);
});
test('workflow actions advance but never reopen a lost lead or overstate a booking',()=>{
 assert.equal(workflowStage('interactions',{}, {stage:'New'},null),'Contacted');
 assert.equal(workflowStage('quotes',{status:'Accepted'},{stage:'Contacted'},{status:'Sent'}),'Quote sent');
 assert.equal(workflowStage('bookings',{status:'Confirmed',suppliersConfirmed:false},{stage:'Quote sent'}),'');
 assert.equal(workflowStage('bookings',{status:'Confirmed',suppliersConfirmed:true},{stage:'Quote sent'}),'Booked');
 assert.equal(workflowStage('quotes',{status:'Sent'},{stage:'Lost / postponed'}),'');
});
test('recommendations reflect accepted quotations and GST setup remains incomplete until entered',()=>{
 const d=blankWorkspace();d.enquiries=[{id:'a',stage:'Quote sent'}];d.quotes=[{enquiryId:'a',status:'Accepted'}];assert.match(recommendedTasks(d,'2026-12-30')[0].title,/Prepare booking/);
 assert.equal(gstSetupIssues({}).length,4);assert.equal(gstSetupIssues({legalName:'Example',billingAddress:'Example',gstin:'01ABCDE1234F1Z5',gstStateCode:'01'}).length,0);
});
