import test from 'node:test';
import assert from 'node:assert/strict';
import {generateDraft,geminiTripContext,aiSettings} from '../src/ai.mjs';
import {handle} from '../src/worker.mjs';
const env={AI_PROVIDER:'gemini',AI_ENABLED:'true',GEMINI_API_KEY:'test-secret',GEMINI_MODEL:'gemini-2.5-flash-lite',AI_RATE_LIMITER:{}};
test('Gemini receives travel preferences without contacts, notes or financial records',()=>{
 const result=geminiTripContext({name:'Private person',phone:'9186384709',email:'private@example.com',notes:'PRIVATE NOTE',destination:'Kashmir',travellers:2});
 assert.deepEqual(result.destination,'Kashmir');const text=JSON.stringify(result);for(const privateText of ['Private person','9186384709','private@example.com','PRIVATE NOTE'])assert.ok(!text.includes(privateText));
 assert.equal(aiSettings(env).enabled,true);assert.equal(aiSettings({...env,GEMINI_API_KEY:''}).enabled,false);
});
test('Gemini uses a server header and structured output without paid tools or fallback calls',async t=>{
 let sent,url,headers;t.mock.method(globalThis,'fetch',async(u,o)=>{url=u;sent=JSON.parse(o.body);headers=o.headers;return Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:'{"title":"Draft"}'}]}}]})});
 const r=await generateDraft(env,{instructions:'Draft only',context:{destination:'Kashmir'},instruction:'Email private@example.com or +91 91863 84709',structured:true});
 assert.equal(r.text,'{"title":"Draft"}');assert.ok(url.startsWith('https://generativelanguage.googleapis.com/'));assert.ok(!url.includes('test-secret'));assert.equal(headers['x-goog-api-key'],'test-secret');assert.equal(sent.generationConfig.responseFormat.text.mimeType,'APPLICATION_JSON');assert.equal(sent.tools,undefined);assert.ok(!JSON.stringify(sent).includes('private@example.com'));assert.ok(!JSON.stringify(sent).includes('91863'));
});
test('Gemini quota and incomplete responses produce actionable errors without retrying',async t=>{
 const mock=t.mock.method(globalThis,'fetch',async()=>new Response('',{status:429}));const input={instructions:'Draft',context:{},instruction:'Winter',structured:true};
 assert.equal((await generateDraft(env,input)).status,429);assert.equal(mock.mock.callCount(),1);
 mock.mock.mockImplementation(async()=>Response.json({candidates:[{finishReason:'MAX_TOKENS',content:{parts:[{text:'partial'}]}}]}));assert.equal((await generateDraft(env,input)).status,502);
});

test('Gemini reply and packing workflows share trip preferences without CRM private records',async t=>{
 const eid=crypto.randomUUID();let sent;
 t.mock.method(globalThis,'fetch',async(url,options={})=>{
  const path=new URL(url).pathname;
  if(path==='/auth/v1/user')return Response.json({id:'owner'});
  if(path==='/rest/v1/crm_memberships')return Response.json([{role:'owner',team_id:'team'}]);
  if(path==='/rest/v1/crm_enquiries')return Response.json([{id:eid,data:{name:'PRIVATE NAME',phone:'9186384709',email:'private@example.test',notes:'PRIVATE NOTE',destination:'Kashmir',travellers:2}}]);
  if(path.startsWith('/rest/'))return Response.json([]);
  sent=JSON.parse(options.body);return Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:'Example travel draft'}]}}]});
 });
 const setup={...env,SUPABASE_URL:'https://test.supabase.co',SUPABASE_PUBLISHABLE_KEY:'public',AI_RATE_LIMITER:{limit:async()=>({success:true})}};
 for(const action of ['reply','followup','packing','review-request','campaign','translate','extract','ask']){
  const r=await handle(new Request('https://crm.test/api/ai',{method:'POST',headers:{Origin:'https://crm.test',cookie:'hh_access=test','Content-Type':'application/json'},body:JSON.stringify({action,enquiryId:eid,instruction:'Short travel draft'})}),setup);
  assert.equal(r.status,200,action);assert.equal((await r.json()).text,'Example travel draft');
  for(const value of ['PRIVATE NAME','PRIVATE NOTE','9186384709','private@example.test'])assert.ok(!JSON.stringify(sent).includes(value),value);
 }
});
