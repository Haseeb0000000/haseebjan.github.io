import test from 'node:test';
import assert from 'node:assert/strict';
import {notifyWebsiteEnquiry,mailEnabled} from '../src/mail.mjs';
const env=(n=1)=>({SMTP2GO_ENABLED:'true',SMTP2GO_API_KEY:'test-only',WEBSITE_INBOX:{prepare:()=>({bind(){return this},first:async()=>({n})})}});
test('mail is disabled by default; no provider call or customer data',async t=>{
 const f=t.mock.method(globalThis,'fetch',()=>{throw Error('unexpected')});
 assert.equal(mailEnabled({SMTP2GO_API_KEY:'test-only'}),false);
 assert.equal(await notifyWebsiteEnquiry({},'x'),false);
 assert.equal(f.mock.callCount(),0);
});
test('send only to fixed business inbox and require explicit provider acceptance',async t=>{
 let body;const f=t.mock.method(globalThis,'fetch',async(url,options)=>{assert.equal(url,'https://api.smtp2go.com/v3/email/send');assert.equal(options.headers['X-Smtp2go-Api-Key'],'test-only');body=JSON.parse(options.body);return new Response(JSON.stringify({data:{succeeded:1,failed:0}}))});
 assert.equal(await notifyWebsiteEnquiry(env(),'test-reference'),true);
 assert.deepEqual(body.to,['holidayhost07@gmail.com']);assert.equal(body.sender,'The Holiday Host <care@theholidayhost.in>');
 assert.match(body.text_body,/test-reference/);assert.equal(f.mock.callCount(),1);
});
test('skip alerts after daily allowance and tolerate failed provider without affecting intake',async t=>{
 const f=t.mock.method(globalThis,'fetch',async()=>new Response(JSON.stringify({data:{succeeded:0,failed:1}})));
 assert.equal(await notifyWebsiteEnquiry(env(21),'x'),false);assert.equal(f.mock.callCount(),0);
 assert.equal(await notifyWebsiteEnquiry(env(),'x'),false);assert.equal(f.mock.callCount(),1);
});

test('provider response accepts documented email ID or positive send count, never HTTP 200 alone or explicit rejection',async()=>{
 const {providerAccepted}=await import('../src/mail.mjs');const r={ok:true};
 assert.equal(providerAccepted(r,{data:{email_id:'provider-message-id'}}),true);
 assert.equal(providerAccepted(r,{data:{succeeded:1,failed:0}}),true);
 assert.equal(providerAccepted(r,{data:{succeeded:0,failed:0}}),false);
 assert.equal(providerAccepted(r,{request_id:'only-request-id'}),false);
 assert.equal(providerAccepted(r,{data:{email_id:'provider-message-id',failed:1}}),false);
 assert.equal(providerAccepted(r,{data:{email_id:'provider-message-id',error_code:'BAD'}}),false);
 assert.equal(providerAccepted({ok:false},{data:{succeeded:1,failed:0}}),false);
});
