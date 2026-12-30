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
