import test from 'node:test';
import assert from 'node:assert/strict';
import {handle} from '../src/worker.mjs';
import {blankWorkspace,validatePayment,validDate} from '../public/features-domain.mjs';

function fixture(t,role='owner',file=null){
 const db=blankWorkspace(),team=crypto.randomUUID(),uid=crypto.randomUUID();
 const env={SUPABASE_URL:'https://test.supabase.co',SUPABASE_PUBLISHABLE_KEY:'publishable-test',AUTH_RATE_LIMITER:{limit:async()=>({success:true})},AI_ENABLED:'false',FILES_ENABLED:file?'true':'false'};
 t.mock.method(globalThis,'fetch',async(input,options={})=>{
  const url=new URL(input),json=value=>new Response(JSON.stringify(value));
  if(url.pathname.startsWith('/storage/v1/object/authenticated/'))return file?new Response(file):new Response(null,{status:404});
  if(url.pathname==='/auth/v1/user')return json({id:uid,email:'owner@example.test'});
  if(url.pathname==='/auth/v1/token')return json({access_token:'test-access',refresh_token:'test-refresh',expires_in:3600,user:{id:uid}});
  if(url.pathname==='/auth/v1/logout')return json({});
  if(url.pathname==='/rest/v1/crm_memberships')return json([{user_id:uid,team_id:team,role}]);
  const type=url.pathname.replace('/rest/v1/crm_','');if(type==='activity'&&url.searchParams.get('select')?.includes('created_by'))return new Response(JSON.stringify({error:'Unknown column'}),{status:400});if(!db[type])throw Error('Unexpected upstream '+url.pathname);
  const id=url.searchParams.get('id')?.replace('eq.','');
  if(options.method==='POST'){db[type].push({...JSON.parse(options.body),id:JSON.parse(options.body).id||crypto.randomUUID(),created_at:new Date().toISOString(),updated_at:new Date().toISOString()});return json(null);}
  if(options.method==='PATCH'){const expected=url.searchParams.get('updated_at')?.slice(3),row=db[type].find(x=>x.id===id&&(!expected||x.updated_at===expected));if(!row)return json([]);Object.assign(row,JSON.parse(options.body),{updated_at:new Date().toISOString()});return json(options.headers?.Prefer==='return=representation'?[row]:null);}
  const rows=db[type].filter(x=>(!id||x.id===id)&&(!url.searchParams.has('team_id')||x.team_id===team)&&(!url.searchParams.has('archived')||!x.archived));const offset=Number(url.searchParams.get('offset')||0),limit=Number(url.searchParams.get('limit')||rows.length);return json(rows.slice(offset,offset+limit));
 });
 async function api(path,method='GET',data){const r=await handle(new Request('https://crm.example.test/api/'+path,{method,headers:{cookie:'hh_access=test-token',Origin:'https://crm.example.test','Content-Type':'application/json'},...(data!==undefined?{body:JSON.stringify(data)}:{})}),env);return {status:r.status,data:await r.json(),headers:r.headers};}
 async function save(type,data,id){const result=await api('records/'+type+(id?'/'+id:''),id?'PATCH':'POST',data);assert.equal(result.status,id?200:201,JSON.stringify(result.data));return id||db[type].at(-1).id;}
 return {api,save,db,team};
}

test('sales-to-operations API workflow preserves links, balances and quote versions',async t=>{
 const {api,save,db}=fixture(t);
 const eid=await save('enquiries',{name:'Workflow sample',destination:'Kashmir',trip:'Winter',stage:'New',travellers:2,start:'2027-01-10'});
 await save('tasks',{title:'Discuss hotels',enquiryId:eid,due:'2027-01-01',done:false});
 const sid=await save('suppliers',{name:'Sample supplier',rate:'5000 per room',validUntil:'2027-02-01',verified:true});
 const q={enquiryId:eid,title:'Winter sample',items:[{label:'Stay',qty:4,rate:5000}],margin:10,tax:0,discount:0,status:'Draft'};
 const qid=await save('quotes',q);await save('quotes',{...q,status:'Sent'},qid);
 assert.equal((await api('records/quotes/'+qid,'PATCH',{...q,status:'Sent',margin:20})).status,409);
 await save('quotes',{...q,status:'Accepted'},qid);
 const b={enquiryId:eid,quoteId:qid,total:22000,paid:0,status:'Pending confirmation',suppliersConfirmed:false,start:'2027-01-10'};
 const bid=await save('bookings',b);
 assert.equal((await api('records/bookings/'+bid,'PATCH',{...b,status:'Confirmed'})).status,400);
 assert.equal((await api('records/bookings/'+bid,'PATCH',{...b,status:'Confirmed',suppliersConfirmed:true})).status,400);
 await save('operations',{bookingId:bid,supplierId:sid,title:'Hotel stay',kind:'Hotel',status:'Confirmed',confirmation:'HOTEL-REF'});
 await save('operations',{bookingId:bid,title:'Private vehicle',kind:'Vehicle',status:'Confirmed',confirmation:'VEHICLE-REF'});
 await save('bookings',{...b,status:'Confirmed',suppliersConfirmed:false},bid);
 const p={bookingId:bid,kind:'Customer receipt',amount:10000,date:'2026-12-18',reference:'TEST-RECEIPT',status:'Verified',checked:true};
 const pid=await save('payments',p);
 assert.equal((await api('records/payments','POST',p)).status,400);
 assert.equal((await api('records/payments/'+pid,'PATCH',{...p,amount:9000})).status,400);
 await save('payments',{...p,kind:'Customer refund',amount:1000,reference:'TEST-REFUND'});
 assert.equal((await api('records/payments','POST',{...p,kind:'Customer refund',amount:20000,reference:'OVER-REFUND'})).status,400);
 const op={bookingId:bid,supplierId:sid,title:'Hotel allocation',kind:'Hotel',due:'2027-01-10',status:'Confirmed'};
 assert.equal((await api('records/operations','POST',op)).status,400);
 await save('operations',{...op,confirmation:'SAMPLE-CONFIRMATION'});
 const did=await save('documents',{enquiryId:eid,title:'Arrival information',status:'Requested',objectPath:'another-team/forged.pdf'});
 assert.equal(db.documents.find(x=>x.id===did).data.objectPath,undefined);
 await save('interactions',{enquiryId:eid,date:'2026-12-18',body:'Sample call summary'});
 await save('campaigns',{title:'Winter draft',body:'Sample message',status:'Draft'});
 await save('templates',{title:'Welcome',body:'Sample reply'});
 await save('settings',{businessName:'The Holiday Host',followupDays:3});
 const loaded=await api('records');assert.equal(loaded.status,200);
 for(const name of ['enquiries','tasks','suppliers','quotes','bookings','payments','operations','documents','interactions','campaigns','templates','settings'])assert.ok(loaded.data[name].length>0,name);
 assert.equal((await api('records/activity','POST',{action:'Forge'})).status,403);
 assert.equal((await api('records/payments/'+pid,'DELETE')).status,400);
 assert.equal((await api('files/'+did+'/upload','POST',{})).status,503);
});

test('staff cannot write owner-only sections; finance is excluded from data loads',async t=>{
 const {api}=fixture(t,'staff');for(const type of ['payments','campaigns','settings','activity'])assert.equal((await api('records/'+type,'POST',{})).status,403,type);
 const r=await api('records');assert.equal(r.status,200);assert.deepEqual(r.data.payments,[]);assert.deepEqual(r.data.campaigns,[]);
});

test('session login and logout use protected cookies; JSON scalars are rejected',async t=>{
 const {api}=fixture(t);const login=await api('auth/login','POST',{email:'owner@example.test',password:'sample-password'});assert.equal(login.status,200);assert.match(login.headers.get('set-cookie'),/HttpOnly/);assert.match(login.headers.get('set-cookie'),/Secure/);
 assert.equal((await api('records/enquiries','POST',null)).status,400);
 const logout=await api('auth/logout','POST',{});assert.equal(logout.status,200);assert.match(logout.headers.get('set-cookie'),/Max-Age=0/);
});

test('verified receipts lock commercial fields and voids require a reason',()=>{
 const p={id:'p',bookingId:'b',kind:'Customer receipt',amount:100,date:'2026-12-18',reference:'REF',status:'Verified',checked:true},b={id:'b',paid:0,total:500};
 assert.throws(()=>validatePayment({...p,amount:110},[p],b));assert.throws(()=>validatePayment({...p,status:'Voided'},[p],b));assert.doesNotThrow(()=>validatePayment({...p,status:'Voided',notes:'Entered twice'},[p],b));
 assert.equal(validDate('2026-02-30'),false);assert.equal(validDate('2028-02-29'),true);
});

test('invitation sessions verify membership and password setup enforces minimum length',async t=>{const {api}=fixture(t);const r=await api('auth/invite-session','POST',{accessToken:'test-invite',refreshToken:'test-refresh'});assert.equal(r.status,200);assert.match(r.headers.get('set-cookie'),/HttpOnly/);assert.equal((await api('auth/password','POST',{password:'short'})).status,400);assert.equal((await api('auth/password','POST',{password:'sample-long-password'})).status,200);});

 test('record loads paginate beyond 1,000 rows without losing relationships',async t=>{const {api,db}=fixture(t);db.enquiries=Array.from({length:1203},(_,i)=>({id:crypto.randomUUID(),data:{name:'Example '+i,stage:'New',travellers:2}}));const r=await api('records');assert.equal(r.status,200);assert.equal(r.data.enquiries.length,1203);assert.equal(new Set(r.data.enquiries.map(e=>e.id)).size,1203);});

test('retrying the same create request cannot duplicate a saved lead',async t=>{const {api,db}=fixture(t);const row={_requestId:crypto.randomUUID(),name:'Retry example',stage:'New',travellers:2};assert.equal((await api('records/enquiries','POST',row)).status,201);const retry=await api('records/enquiries','POST',row);assert.equal(retry.status,201);assert.equal(retry.data.replayed,true);assert.equal(db.enquiries.length,1);assert.equal(db.enquiries[0].data._requestId,undefined);});

test('a stale editor cannot overwrite a newer saved record',async t=>{const {api,save,db}=fixture(t);const row={name:'Version example',stage:'New',travellers:2};const id=await save('enquiries',row);db.enquiries[0].updated_at='2026-12-19T00:00:02Z';const result=await api('records/enquiries/'+id,'PATCH',{...row,name:'Stale name',updatedAt:'2026-12-19T00:00:01Z'});assert.equal(result.status,409);assert.equal(db.enquiries[0].data.name,'Version example');assert.equal((await api('records/enquiries/'+id,'PATCH',{...row,name:'Current edit',updatedAt:'2026-12-19T00:00:02Z'})).status,200);});



test('owner backup includes fresh active and archived rows and an attachment inventory, not credentials',async t=>{
 const {api,db,team}=fixture(t);
 const row=(data,archived=false,team_id=team)=>({id:crypto.randomUUID(),team_id,data,archived,created_at:'2026-12-20T00:00:00Z',updated_at:'2026-12-20T00:00:00Z'});
 db.enquiries.push(row({name:'Active sample'}),row({name:'Archived sample'},true),row({name:'Different team'},false,crypto.randomUUID()));
 db.documents.push(row({objectPath:team+'/sample.pdf',fileName:'sample.pdf',size:123},true));
 const result=await api('backup');assert.equal(result.status,200);assert.equal(result.data.schemaVersion,3);
 assert.equal(result.data.records.enquiries.length,2);assert.equal(result.data.records.enquiries[1].archived,true);
 assert.equal(result.data.attachments.length,1);assert.equal(result.data.attachments[0].archived,true);
 assert.equal(result.data.includesFileContents,false);assert.equal(result.data.includesAuthentication,false);
 assert.equal(result.headers.get('cache-control'),'no-store');
 assert.ok(!JSON.stringify(result.data).includes('test-token'));
});
test('staff cannot download all records or archived records using the owner backup endpoint',async t=>{
 const {api}=fixture(t,'staff');assert.equal((await api('backup')).status,403);
});


test('full owner backup preserves archived file bytes and verifies their digest',async t=>{
 const bytes=new TextEncoder().encode('%PDF-1.7\nfictional');const {api,db,team}=fixture(t,'owner',bytes);
 db.documents.push({id:crypto.randomUUID(),team_id:team,archived:true,data:{objectPath:team+'/sample.pdf',fileName:'sample.pdf',mediaType:'application/pdf',size:bytes.length}});
 const result=await api('backup/full');assert.equal(result.status,200);assert.equal(result.data.schemaVersion,4);assert.equal(result.data.includesFileContents,true);assert.deepEqual(Buffer.from(result.data.attachments[0].contentBase64,'base64'),Buffer.from(bytes));assert.match(result.data.attachments[0].sha256,/^[a-f0-9]{64}$/);
});
test('full backup fails closed rather than silently omitting a missing file',async t=>{
 const {api,db,team}=fixture(t,'owner',new TextEncoder().encode('%PDF-bad'));
 db.documents.push({id:crypto.randomUUID(),team_id:team,data:{objectPath:team+'/sample.pdf',fileName:'sample.pdf',mediaType:'application/pdf',size:500}});
 assert.equal((await api('backup/full')).status,409);
});
test('staff cannot access the full backup route even with file access',async t=>{const {api}=fixture(t,'staff');assert.equal((await api('backup/full')).status,403)});
