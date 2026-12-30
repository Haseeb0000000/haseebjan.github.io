import test from 'node:test';
import assert from 'node:assert/strict';
import {portalSnapshot,customerPortalPublic,customerPortalAdmin} from '../src/customer-portal.mjs';
import {renderPortal} from '../public/portal-view.mjs';
import {canViewSection} from '../public/access.mjs';
const lead={id:'a',destination:'Kashmir',start:'2027-01-01',travellers:2,name:'PRIVATE',phone:'PRIVATE',notes:'PRIVATE'};
const it={enquiryId:'a',recordType:'travel-itinerary',reviewStatus:'Ready to share',title:'Winter escape',days:[{title:'Arrival',description:'<script>alert(1)</script>',stay:'Hotel',secret:'PRIVATE'}],notes:'PRIVATE',objectPath:'PRIVATE'};
const q={enquiryId:'a',status:'Sent',title:'Deluxe',items:[{label:'PRIVATE',qty:1,rate:100}],margin:20,tax:0,notes:'PRIVATE'};
const b={id:'b',enquiryId:'a',status:'Confirmed',total:120,paid:20,notes:'PRIVATE'};
test('allowlisted customer view excludes raw identifiers, internal pricing, notes and payment transactions',()=>{
 const s=portalSnapshot(lead,it,[q],b,[{bookingId:'b',kind:'Customer receipt',status:'Verified',amount:30,reference:'PRIVATE'},{bookingId:'b',kind:'Customer receipt',status:'Pending',amount:50}]);
 assert.deepEqual(s.payments,{total:120,received:50,balance:70});assert.equal(s.quotes[0].total,120);assert.ok(!JSON.stringify(s).includes('PRIVATE'));assert.ok(!JSON.stringify(s).includes('margin'));assert.ok(!renderPortal(s).includes('<script>'));
});
test('draft, unrelated and unconfirmed records cannot be shared',()=>{
 assert.throws(()=>portalSnapshot(lead,{...it,reviewStatus:'Draft'},[],null));
 assert.throws(()=>portalSnapshot(lead,it,[{...q,enquiryId:'other'}],null));
 assert.throws(()=>portalSnapshot(lead,it,[],{...b,status:'Pending confirmation'}));
 assert.throws(()=>portalSnapshot(lead,it,[],null,[]));
});
test('payment details are opt-in and owner-only section is enforced',()=>{
 assert.equal(portalSnapshot(lead,null,[],b).payments,null);
 assert.equal(canViewSection({role:'staff'},'customer-portal'),false);
 assert.equal(canViewSection({role:'owner'},'customer-portal'),true);
});
test('public endpoint refuses wrong origin, missing tokens, expired and rate-limited requests',async()=>{
 const json=(value,status=200)=>new Response(JSON.stringify(value),{status});
 const origin='https://crm.example', req=(o=origin,token='a'.repeat(64))=>new Request(origin+'/api/customer-portal/view',{method:'POST',headers:{origin:o,'x-portal-token':token}});
 const env={WEBSITE_INBOX:{prepare:()=>({bind:()=>({first:async()=>null})})},AUTH_RATE_LIMITER:{limit:async()=>({success:true})}};
 assert.equal((await customerPortalPublic(req('https://other.example'),env,{json})).status,403);
 assert.equal((await customerPortalPublic(req(origin,'bad'),env,{json})).status,404);
 assert.equal((await customerPortalPublic(req(),env,{json})).status,410);
 env.AUTH_RATE_LIMITER.limit=async()=>({success:false});assert.equal((await customerPortalPublic(req(),env,{json})).status,429);
});
test('staff denied at admin endpoint before database access',async()=>{
 const req=new Request('https://crm.example/api/customer-portal/00000000-0000-0000-0000-000000000001/status',{method:'POST'});
 await assert.rejects(customerPortalAdmin(req,{}, {role:'staff'},{fail:(status)=>{throw Error(String(status))}}),/403/);
});
test('preview, issue, replace and revoke work with actual SQLite constraints and hashed tokens',async()=>{
 const {DatabaseSync}=await import('node:sqlite');
 const fs=await import('node:fs');
 const db=new DatabaseSync(':memory:');db.exec(fs.readFileSync(new URL('../database/customer-portal-d1.sql',import.meta.url),'utf8'));
 const env={WEBSITE_INBOX:{prepare:sql=>({bind:(...args)=>({first:async()=>db.prepare(sql).get(...args),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})})})},AUTH_RATE_LIMITER:{limit:async()=>({success:true})}};
 const id='00000000-0000-0000-0000-000000000001',itId='00000000-0000-0000-0000-000000000002',origin='https://crm.example',identity={role:'owner',team_id:'test'};
 const json=(v,status=200)=>new Response(JSON.stringify(v),{status});
 const functions={body:r=>r.json(),findRecord:async(_,type)=>type==='enquiries'?{...lead,id}:{...it,enquiryId:id},fail:(status,msg)=>{throw Object.assign(Error(msg),{status})},json};
 const admin=async(action,input={})=>(await customerPortalAdmin(new Request(origin+'/api/customer-portal/'+id+'/'+action,{method:'POST',body:JSON.stringify(input)}),env,identity,functions)).json();
 const view=async url=>customerPortalPublic(new Request(origin+'/api/customer-portal/view',{method:'POST',headers:{origin,'x-portal-token':url.split('#')[1]}}),env,{json});
 const input={itineraryId:itId,quoteIds:[],includePayments:false,days:7};
 const preview=await admin('preview',input);
 await assert.rejects(admin('create',{...input,fingerprint:'wrong'}),{status:409});
 const first=await admin('create',{...input,fingerprint:preview.fingerprint});
 assert.equal((await view(first.url)).status,200);
 assert.notEqual(db.prepare('SELECT token_hash FROM customer_portals').get().token_hash,first.url.split('#')[1]);
 await assert.rejects(admin('create',{...input,fingerprint:preview.fingerprint}),{status:409});
 await assert.rejects(admin('create',{...input,fingerprint:preview.fingerprint,replace:true}),{status:409});
 const replacement=await admin('preview',input);const second=await admin('create',{...input,fingerprint:replacement.fingerprint,replace:true});assert.equal((await view(first.url)).status,410);assert.equal((await view(second.url)).status,200);
 await admin('revoke');assert.equal((await view(second.url)).status,410);assert.equal(db.prepare('SELECT snapshot_json FROM customer_portals').get().snapshot_json,'');
 db.close();
});

const guest={...lead,name:'Fictional guest'};
const hotel={id:'h',bookingId:'b',kind:'Hotel',status:'Confirmed',confirmation:'TEST-H',serviceDate:'2027-01-01',serviceEnd:'2027-01-03',propertyName:'Fictional hotel',propertyAddress:'Example street',roomType:'Deluxe',roomCount:'1',mealPlan:'Breakfast',customerInstructions:'Ask at reception.',notes:'PRIVATE',supplierId:'PRIVATE',assignee:'PRIVATE',rate:12345,title:'PRIVATE'};
const transfer={id:'t',bookingId:'b',kind:'Airport pickup',status:'Confirmed',confirmation:'TEST-T',serviceDate:'2027-01-01',serviceTime:'12:00',pickupPoint:'Terminal',dropPoint:'Fictional hotel',driverName:'Fictional driver',driverPhone:'+91 0000000000',vehicleType:'Example car',vehicleNumber:'TEST',notes:'PRIVATE',propertyName:'PRIVATE'};
test('selected confirmed travel vouchers are allowlisted and printable, old snapshots still work',()=>{
 const s=portalSnapshot(guest,null,[],b,null,[hotel,transfer]);assert.equal(s.vouchers.length,2);assert.equal(s.vouchers[0].details.propertyName,'Fictional hotel');assert.equal(s.vouchers[1].details.driverName,'Fictional driver');assert.equal(s.payments,null);assert.ok(!JSON.stringify(s).includes('PRIVATE'));assert.ok(!JSON.stringify(s).includes('12345'));
 const html=renderPortal(s,{printable:true});assert.match(html,/Hotel accommodation voucher/);assert.match(html,/Airport transfer voucher/);assert.match(html,/Print \/ save voucher PDF/);assert.match(html,/Check-in/);assert.ok(!html.replace('YOUR PRIVATE TRAVEL PLAN','').includes('PRIVATE'));
 assert.ok(!renderPortal(s).includes('data-print-voucher'));const old={...s};delete old.vouchers;assert.ok(!renderPortal(old).includes('Travel vouchers'));
});
test('vouchers are optional, limited, and must belong to the selected confirmed booking',()=>{
 assert.equal(portalSnapshot(guest,null,[],b).vouchers.length,0);
 for(const rows of [[{...hotel,bookingId:'other'}],[{...hotel,status:'Requested'}],[{...hotel,checklistKey:'hotel'}],[{...hotel,propertyName:''}],[hotel,hotel],Array.from({length:21},(_,i)=>({...hotel,id:'h'+i}))])assert.throws(()=>portalSnapshot(guest,null,[],b,null,rows));
 assert.throws(()=>portalSnapshot(guest,it,[],null,null,[hotel]));
 assert.throws(()=>portalSnapshot(guest,null,[],{...b,status:'Cancelled'},null,[hotel]));
 const html=renderPortal(portalSnapshot(guest,null,[],b,null,[{...hotel,customerInstructions:'<script>bad()</script>'}]));assert.ok(!html.includes('<script>'));assert.match(html,/&lt;script&gt;/);
});
test('server selects the exact booking and vouchers, rejects stale preview and unrelated operations',async()=>{
 const {DatabaseSync}=await import('node:sqlite');const fs=await import('node:fs');
 const db=new DatabaseSync(':memory:');db.exec(fs.readFileSync(new URL('../database/customer-portal-d1.sql',import.meta.url),'utf8'));
 const env={WEBSITE_INBOX:{prepare:sql=>({bind:(...args)=>({first:async()=>db.prepare(sql).get(...args),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})})})},AUTH_RATE_LIMITER:{limit:async()=>({success:true})}};
 const id='00000000-0000-0000-0000-000000000001',bid='00000000-0000-0000-0000-000000000003',vid='00000000-0000-0000-0000-000000000004',origin='https://crm.example',identity={role:'owner',team_id:'test'};
 let operation={...hotel,id:vid,bookingId:bid};
 const json=(v,status=200)=>new Response(JSON.stringify(v),{status});
 const f={body:r=>r.json(),findRecord:async(_,type,recordId)=>{if(type==='enquiries'&&recordId===id)return {...guest,id};if(type==='bookings'&&recordId===bid)return {...b,id:bid,enquiryId:id};if(type==='operations'&&recordId===vid)return operation;throw Error('Not found');},fail:(status,msg)=>{throw Object.assign(Error(msg),{status})},json};
 const admin=async(action,input={})=>(await customerPortalAdmin(new Request(origin+'/api/customer-portal/'+id+'/'+action,{method:'POST',body:JSON.stringify(input)}),env,identity,f)).json();
 const input={bookingId:bid,voucherIds:[vid],quoteIds:[],includePayments:false,days:7};
 const preview=await admin('preview',input);assert.equal(preview.snapshot.vouchers[0].reference,'TEST-H');
 operation={...operation,confirmation:'UPDATED'};await assert.rejects(admin('create',{...input,fingerprint:preview.fingerprint}),{status:409});
 operation={...operation,bookingId:'other'};await assert.rejects(admin('preview',input),{status:400});
 operation={...operation,bookingId:bid};await assert.rejects(admin('preview',{...input,bookingId:''}),{status:400});await assert.rejects(admin('preview',{...input,voucherIds:[vid,vid]}),{status:400});
 const next=await admin('preview',input),created=await admin('create',{...input,fingerprint:next.fingerprint});
 const response=await customerPortalPublic(new Request(origin+'/api/customer-portal/view',{method:'POST',headers:{origin,'x-portal-token':created.url.split('#')[1]}}),env,{json});
 const shared=await response.json();assert.equal(shared.snapshot.vouchers[0].reference,'UPDATED');assert.ok(!JSON.stringify(shared).includes('PRIVATE'));
 operation={...operation,confirmation:'NEW INTERNAL CHANGE'};assert.equal(JSON.parse(db.prepare('SELECT snapshot_json FROM customer_portals').get().snapshot_json).vouchers[0].reference,'UPDATED');
 db.close();
});
