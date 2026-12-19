import test from 'node:test';
import assert from 'node:assert/strict';
import {money,quoteTotals,quoteChanged,validateRecord,aiContext,briefing,today} from '../public/domain.mjs';
import {demoData} from '../public/demo.mjs';
test('quotation uses cost markup, discount then tax in paise',()=>{assert.deepEqual(quoteTotals({items:[{qty:3,rate:100.15}],margin:10,discount:20,tax:5}),{cost:300.45,markup:30.05,discount:20,tax:15.53,total:326.03,estimatedMargin:10.05})});
test('reject invalid prices, quantities and discounts',()=>{for(const q of [{items:[{qty:0,rate:10}]},{items:[{qty:1,rate:-1}]},{items:[{qty:1,rate:10}],discount:11},{items:[{qty:1,rate:10}],tax:Infinity}])assert.throws(()=>quoteTotals(q))});
test('booking confirmation needs supplier confirmation and valid payments',()=>{const b={enquiryId:'e',quoteId:'q',status:'Confirmed',total:100,paid:0};assert.throws(()=>validateRecord('bookings',b));assert.doesNotThrow(()=>validateRecord('bookings',{...b,suppliersConfirmed:true}));assert.throws(()=>validateRecord('bookings',{...b,suppliersConfirmed:true,paid:101}));});
test('AI context omits direct contact details and names',()=>{const data=demoData();data.enquiries[0].email='private@example.com';data.enquiries[0].phone='9999999999';const context=JSON.stringify(aiContext(data,'sample-1'));assert.ok(!context.includes('private@example.com'));assert.ok(!context.includes('9999999999'));assert.ok(!context.includes('Sample couple'));assert.ok(!context.includes('Sample family'))});
test('briefing includes overdue tasks and excludes cancelled payment balances',()=>{const data=demoData();data.tasks.push({id:'t',due:'2020-01-01',done:false});data.bookings=[{start:today(),status:'Cancelled',total:10000,paid:0},{start:today(),status:'Confirmed',total:10000,paid:4000}];const b=briefing(data);assert.equal(b.followups.length,3);assert.equal(b.outstanding,6000);assert.equal(b.arrivals.length,1)});
test('all initial sample records satisfy validation',()=>{const data=demoData();for(const [type,rows]of Object.entries(data))for(const row of rows)assert.doesNotThrow(()=>validateRecord(type,row))});
test('quote status changes preserve a version but costing changes need a revision',()=>{const q=demoData().quotes[0];assert.equal(quoteChanged(q,{...q,status:'Accepted'}),false);assert.equal(quoteChanged(q,{...q,margin:20}),true)});
test('verified supplier rates require a value and validity date',()=>{assert.throws(()=>validateRecord('suppliers',{name:'Sample',verified:true}));assert.doesNotThrow(()=>validateRecord('suppliers',{name:'Sample',verified:true,rate:'₹5,000 / room / night',validUntil:'2027-01-31'}))});

test('active trip stages cannot bypass supplier confirmation',()=>{for(const status of ['Confirmed','Travelling','Completed'])assert.throws(()=>validateRecord('bookings',{enquiryId:'e',quoteId:'q',total:100,paid:0,status,suppliersConfirmed:false}),/supplier/);});

test('money displays paise without rounding commercial totals to whole rupees',()=>{assert.match(money(89.99),/89\.99/);assert.match(money(100),/100$/);});
