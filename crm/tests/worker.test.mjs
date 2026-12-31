import test from 'node:test';
import assert from 'node:assert/strict';
import {handle} from '../src/worker.mjs';
const env={SUPABASE_URL:'https://test.supabase.co',SUPABASE_PUBLISHABLE_KEY:'public-test-key',DEMO_ENABLED:'false',AI_ENABLED:'false',ASSETS:{fetch:async()=>new Response('asset')}};
const request=(p,options={})=>new Request('https://crm.example.com/api/'+p,options);
test('config exposes no secrets and preview is off by default',async()=>{const r=await handle(request('config'),env);const data=await r.json();assert.equal(data.demoEnabled,false);assert.equal(data.aiEnabled,false);assert.equal(data.configured,true);assert.ok(!JSON.stringify(data).includes('public-test-key'))});
test('anonymous customer records are inaccessible',async()=>{const r=await handle(request('records'),env);assert.equal(r.status,401);assert.equal(r.headers.get('cache-control'),'no-store')});
test('cross-origin mutation is rejected before database access',async()=>{const r=await handle(request('records/enquiries',{method:'POST',headers:{Origin:'https://evil.example','Content-Type':'application/json'},body:'{}'}),env);assert.equal(r.status,403)});
test('login fails closed without rate protection',async()=>{const r=await handle(request('auth/login',{method:'POST',headers:{Origin:'https://crm.example.com','Content-Type':'application/json'},body:'{}'}),env);assert.equal(r.status,503)});
test('oversized login request is rejected',async()=>{const r=await handle(request('auth/login',{method:'POST',headers:{Origin:'https://crm.example.com','Content-Type':'application/json'},body:JSON.stringify({email:'x',password:'x'.repeat(41000)})}),{...env,AUTH_RATE_LIMITER:{limit:async()=>({success:true})}});assert.equal(r.status,413)});
test('unconfigured backend does not pretend records have been saved',async()=>{const r=await handle(request('records'),{});assert.equal(r.status,503)});
test('assets get CSP and noindex headers',async()=>{const r=await handle(new Request('https://crm.example.com/'),env);assert.ok(r.headers.get('Content-Security-Policy').includes("connect-src 'self'"));assert.equal(r.headers.get('X-Robots-Tag'),'noindex, nofollow')});

test('employee email code route is disabled until verified SMTP and OTP template are configured',async()=>{
 const r=await handle(request('auth/email-code',{method:'POST',headers:{Origin:'https://crm.example.com','Content-Type':'application/json'},body:JSON.stringify({email:'test@example.com'})}),env);
 assert.equal(r.status,503);
});
test('employee code request never provisions an auth user, rate protection is required',async()=>{
 const req=()=>request('auth/email-code',{method:'POST',headers:{Origin:'https://crm.example.com','Content-Type':'application/json'},body:JSON.stringify({email:'test@example.com'})});
 assert.equal((await handle(req(),{...env,EMAIL_OTP_ENABLED:'true'})).status,503);
 const orig=globalThis.fetch;let payload;
 try{globalThis.fetch=async(url,options)=>{assert.match(url,/auth\/v1\/otp$/);payload=JSON.parse(options.body);return Response.json({})};
 const r=await handle(req(),{...env,EMAIL_OTP_ENABLED:'true',AUTH_RATE_LIMITER:{limit:async()=>({success:true})}});
 assert.equal(r.status,200);assert.equal(payload.create_user,false);assert.equal(payload.email,'test@example.com');}
 finally{globalThis.fetch=orig}
});
test('only verified active staff receive email-code session cookies',async()=>{
 const orig=globalThis.fetch;
 const req=()=>request('auth/verify-code',{method:'POST',headers:{Origin:'https://crm.example.com','Content-Type':'application/json'},body:JSON.stringify({email:'training@example.com',code:'123456'})});
 const configured={...env,EMAIL_OTP_ENABLED:'true',AUTH_RATE_LIMITER:{limit:async()=>({success:true})}};
 try{for(const member of [{role:'staff',active:true},{role:'staff',active:false},{role:'owner',active:true}]){
 globalThis.fetch=async(url)=>{if(url.includes('/auth/v1/verify'))return Response.json({user:{id:'sample'},access_token:'test-token',refresh_token:'test-refresh',expires_in:3600});if(url.includes('/crm_memberships'))return Response.json([member]);if(url.includes('/logout'))return Response.json({});throw Error('Unexpected path')};
 const r=await handle(req(),configured),active=member.role==='staff'&&member.active;assert.equal(r.status,active?200:403);assert.equal(Boolean(r.headers.get('set-cookie')),active);
 }}finally{globalThis.fetch=orig}
});
