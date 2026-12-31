import test from 'node:test';
import assert from 'node:assert/strict';
import {rateGroups,costFromRates,supplierAllocations,validateSupplierExtras,validatePdfDesign,guidedRoute} from '../public/enhancements-domain.mjs';
import {validateRecord} from '../public/domain.mjs';
import {canViewSection} from '../public/access.mjs';
const band=(start,end,rate,over={})=>({category:'Deluxe room',meal:'MAP',unit:'Room/night',start,end,rate,checked:true,confirmedOn:'2026-12-20',...over});
const hotel={name:'Example hotel',type:'Hotel',rateBands:[band('2027-01-01','2027-01-15',2500),band('2027-01-16','2027-01-31',3200)]};
test('cost calculator splits seasonal room-night rates and uses actual checked cost',()=>{
 validateRecord('suppliers',hotel);
 const rows=costFromRates(hotel,rateGroups(hotel)[0].key,'2027-01-14','2027-01-17',2,'2026-12-30');
 assert.deepEqual(rows.map(r=>[r.qty,r.rate]),[[4,2500],[4,3200]]);
 assert.equal(rows.reduce((s,r)=>s+r.qty*r.rate,0),22800);
});
test('cost calculator refuses missing and unconfirmed dates or future confirmation',()=>{
 const key=rateGroups(hotel)[0].key;
 assert.throws(()=>costFromRates(hotel,key,'2027-01-31','2027-02-01',1,'2026-12-30'),/No checked rate/);
 assert.throws(()=>costFromRates(hotel,key,'2027-01-01','2027-01-01',1,'2026-12-01'),/No checked rate/);
 const unchecked={...hotel,rateBands:[band('2027-01-01','2027-01-31',2000,{checked:false,confirmedOn:''})]};
 assert.throws(()=>costFromRates(unchecked,key,'2027-01-01','2027-01-01',1,'2026-12-30'),/No checked rate/);
});
test('supplier validation rejects overlapping or incorrect rate bands and unsafe photos',()=>{
 assert.throws(()=>validateSupplierExtras({...hotel,rateBands:[...hotel.rateBands,band('2027-01-15','2027-01-17',4500)]}),/overlap/);
 assert.throws(()=>validateSupplierExtras({...hotel,photos:['https://external.example/photo']}),/JPEG/);
 assert.throws(()=>validateSupplierExtras({...hotel,rateBands:[band('2027-02-30','2027-03-01',0)]}),/valid INR/);
 assert.doesNotThrow(()=>validateSupplierExtras({...hotel,photos:['data:image/jpeg;base64,YWJjZA==']}));
});
test('supplier calendar only includes active linked arrangements and excludes hotel checkout',()=>{
 const ops=[{id:'a',supplierId:'s',bookingId:'b',kind:'Hotel',serviceDate:'2027-01-01',serviceEnd:'2027-01-03',roomCount:'2',status:'Confirmed'},{id:'c',supplierId:'s',bookingId:'x',kind:'Hotel',serviceDate:'2027-01-01',serviceEnd:'2027-01-05'}];
 const result=supplierAllocations('s',ops,[{id:'b',status:'Confirmed'},{id:'x',status:'Cancelled'}],['2027-01-01','2027-01-02','2027-01-03']);
 assert.deepEqual(result.map(d=>d.rows.length),[1,1,0]);assert.equal(result[0].rows[0].roomCount,2);
});
test('PDF designs strictly validate allowed values and template permissions',()=>{
 const record={recordType:'pdf-design',kind:'PDF design',title:'Winter',body:'Design',design:{theme:'photo',color:'forest',photos:true,tagline:'Welcome',footer:'Thank you'}};
 validatePdfDesign(record);validateRecord('templates',record);assert.throws(()=>validatePdfDesign({...record,design:{...record.design,color:'url(evil)'}}));
 assert.equal(canViewSection({role:'staff',permissions:{templates:'view'}},'pdf-designs'),true);
 assert.equal(canViewSection({role:'staff',permissions:{suppliers:'none'}},'supplier-calendar'),false);
});
test('guided trip route handles gaps without making bookings and enforces prompt budget',()=>{
 assert.equal(guidedRoute(['Srinagar','','Gulmarg']),'Day 1: Srinagar\nDay 3: Gulmarg');
 assert.throws(()=>guidedRoute(Array(30).fill('x'.repeat(100))),/800/);
});

import {supplierCategory,supplierDetailFields,supplierRateRow,supplierFields} from '../public/supplier-tools.mjs';
test('supplier form adapts service details and rate units for every category',()=>{
 for(const [type,detail,unit] of [
  ['Hotel','Room heating','Room/night'],['Houseboat','Boarding / jetty point','Room/night'],
  ['Transport','Passenger seating','Vehicle/day'],['Guide','Languages','Per service'],
  ['Activity','Activity type','Per person'],['Other','Service type','Per service']
 ]){
  const form=supplierDetailFields({type});
  assert.ok(form.includes(detail),type);
  const rate=supplierRateRow({},type);
  assert.ok(rate.includes('value="'+unit+'"'),type);
  assert.ok(rate.includes(supplierCategory(type).itemLabel),type);
  if(!['Hotel','Houseboat'].includes(type)){assert.ok(!form.includes('Room heating'));assert.ok(!form.includes('Meal plan'));assert.ok(!rate.includes('Meal basis (optional)'));assert.ok(!rate.includes('value="Room/night"'));}
 }
});
test('supplier form preserves existing nonstandard rate units, free text and legacy data',()=>{
 const rate={category:'Custom & special',meal:'Old meal note',unit:'Room/night',start:'2027-01-01',end:'2027-01-04',rate:1234,checked:true,confirmedOn:'2026-12-31'};
 const html=supplierRateRow(rate,'Transport');
 assert.ok(html.includes('Custom &amp; special'));
 assert.ok(html.includes('Room/night (existing rate)'));
 assert.ok(html.includes('Previously recorded meal basis'));
 assert.ok(html.includes('Old meal note'));
 assert.ok(html.includes('1234'));
 assert.ok(supplierFields({type:'Activity',rateBands:[rate]},false).includes('Activity & ticket rates'));
 assert.ok(supplierDetailFields({type:'Guide',guideLanguages:'Hindi & English'}).includes('Hindi &amp; English'));
 assert.doesNotThrow(()=>validateRecord('suppliers',{type:'Guide',name:'Example guide',guideLanguages:'Hindi & English',rateBands:[]}));
});

import {quoteTotals,quoteChanged} from '../public/domain.mjs';
import {travelPresetField,activityPresets} from '../public/supplier-tools.mjs';
test('fixed markup uses exact rupee amount and changes commercial quote revision',()=>{
 const legacy={items:[{label:'Hotel',qty:3,rate:1000}],margin:15,tax:0,discount:0};
 const fixed={...legacy,markupMode:'fixed',markupAmount:777.25};
 assert.equal(quoteTotals(legacy).total,3450);
 assert.equal(quoteTotals(fixed).total,3777.25);
 assert.equal(quoteChanged(legacy,fixed),true);
 assert.equal(quoteChanged(legacy,{...legacy,markupMode:'percent',markupAmount:0}),false);
 assert.throws(()=>quoteTotals({...fixed,markupAmount:-1}));
});
test('activity selector offers optional by default and included choice with custom text retained',()=>{
 const html=travelPresetField('<input value="Custom">',activityPresets,{activity:true});
 assert.ok(html.includes('<option>Optional</option><option>Included</option>'));
 assert.ok(html.includes('Shikara ride'));
 assert.ok(html.includes('value="Custom"'));
});
