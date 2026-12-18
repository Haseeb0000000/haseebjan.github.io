import test from 'node:test';
import assert from 'node:assert/strict';
import {generateDraft,geminiTripContext,aiSettings} from '../src/ai.mjs';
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
