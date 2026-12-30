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
 const second=await admin('create',{...input,fingerprint:preview.fingerprint,replace:true});assert.equal((await view(first.url)).status,410);assert.equal((await view(second.url)).status,200);
 await admin('revoke');assert.equal((await view(second.url)).status,410);assert.equal(db.prepare('SELECT snapshot_json FROM customer_portals').get().snapshot_json,'');
 db.close();
});
