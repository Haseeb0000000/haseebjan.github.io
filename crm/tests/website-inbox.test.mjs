import test from 'node:test';
import assert from 'node:assert/strict';
import {handle} from '../src/worker.mjs';
const message=`Hello The Holiday Host,

I would like to discuss a trip.

Name: Inbox sample
Phone: +91 00000 00000
Email: sample@example.test
Destination: Kashmir
Journey: Winter holiday
Travellers: 2
Preferred start date: Flexible
Travelling from: Delhi
Children’s ages: Not specified
Land budget / person: To discuss
Stay preference: To discuss
Travel pace: Relaxed

Preferences:
Snow and sightseeing

Please share a suggested itinerary and a quote for my trip.`;
function fixture(t,{role='owner',team='team',verified=true,hostname='theholidayhost.in',action='website_enquiry'}={}){
 const rows=new Map(),leads=new Map(),db={prepare(sql){let args=[];return {bind(...p){args=p;return this},async first(){return rows.get(args[0])||null},async all(){return {results:[...rows.values()].filter(r=>!r.imported_at)}},async run(){if(sql.startsWith('INSERT')){if(rows.has(args[0])||[...rows.values()].some(r=>r.token_hash===args[1]))return {meta:{changes:0}};rows.set(args[0],{id:args[0],token_hash:args[1],payload:args[2],received_at:args[3]});return {meta:{changes:1}}}const r=rows.get(args[1]);r.imported_at=args[0];r.payload='{}';return {meta:{changes:1}}}}}};
 const env={WEBSITE_INBOX:db,WEBSITE_TURNSTILE_SECRET:'not-real',WEBSITE_TEAM_ID:'team',AUTH_RATE_LIMITER:{limit:async()=>({success:true})},SUPABASE_URL:'https://test.supabase.co',SUPABASE_PUBLISHABLE_KEY:'test'};
 t.mock.method(globalThis,'fetch',async(url,opts={})=>{const u=new URL(url);const json=d=>new Response(JSON.stringify(d));if(u.hostname==='challenges.cloudflare.com')return json({success:verified,hostname,action});if(u.pathname==='/auth/v1/user')return json({id:'fake-user'});if(u.pathname==='/rest/v1/crm_memberships')return json([{team_id:team,role,active:true}]);if(u.pathname==='/rest/v1/crm_enquiries'){if(opts.method==='POST'){const r=JSON.parse(opts.body);leads.set(r.id,r);return json(null)}return json([...leads.values()].filter(r=>r.id===u.searchParams.get('id')?.slice(3)))}throw Error('unexpected '+u.pathname)});
 async function call(path,method='GET',data,origin='https://crm.example.test',auth=true){return handle(new Request('https://crm.example.test/api/'+path,{method,headers:{Origin:origin,'Content-Type':'application/json',...(auth?{cookie:'hh_access=test'}:{})},...(data?{body:JSON.stringify(data)}:{})}),env)}
 const input={requestId:crypto.randomUUID(),token:'fictional-token',message,contactConsent:true};
 return {call,input,rows,leads};
}
test('website intake requires valid origin, consent and verification, queues a single lead and permits authenticated import',async t=>{
 const {call,input,rows,leads}=fixture(t);
 assert.equal((await call('website-intake','POST',input,'https://untrusted.test',false)).status,403);
 assert.equal((await call('website-intake','POST',{...input,contactConsent:false},'https://theholidayhost.in',false)).status,400);
 const response=await call('website-intake','POST',input,'https://theholidayhost.in',false);
 assert.equal(response.status,201);assert.equal(response.headers.get('access-control-allow-origin'),'https://theholidayhost.in');
 assert.equal((await call('website-intake','POST',input,'https://theholidayhost.in',false)).status,200);
 assert.equal((await call('website-intake','POST',{...input,requestId:crypto.randomUUID()},'https://theholidayhost.in',false)).status,409);
 assert.equal(rows.size,1);assert.equal(leads.size,0);
 assert.equal((await call('website-inbox','GET',null,'https://crm.example.test',false)).status,401);
 const list=await(await call('website-inbox')).json();assert.equal(list.entries[0].lead.marketingConsent,false);
 assert.equal((await call('website-inbox/'+input.requestId+'/import','POST',{})).status,200);
 assert.equal((await call('website-inbox/'+input.requestId+'/import','POST',{})).status,200);
 assert.equal(leads.size,1);assert.equal(rows.get(input.requestId).payload,'{}');
});
for(const [description,options] of [['failed verification',{verified:false}],['wrong hostname',{hostname:'localhost'}],['wrong action',{action:'login'}]])test('intake rejects '+description,async t=>{const {call,input,rows}=fixture(t,options);assert.equal((await call('website-intake','POST',input,'https://theholidayhost.in',false)).status,403);assert.equal(rows.size,0)});
test('another team cannot see website inbox',async t=>{const {call}=fixture(t,{team:'different'});assert.equal((await call('website-inbox')).status,403)});
