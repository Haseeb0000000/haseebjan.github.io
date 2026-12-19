import test from 'node:test';
import assert from 'node:assert/strict';
import {staffDefaults} from '../public/access.mjs';
let handler;
globalThis.Deno={env:{get:key=>key==='SUPABASE_URL'?'https://test.supabase.co':'server-secret'},serve:fn=>{handler=fn}};
await import('../supabase/functions/crm-team/deploy.ts');
const request=input=>new Request('https://functions.example/crm-team',{method:'POST',headers:{Authorization:'Bearer user-token','Content-Type':'application/json'},body:JSON.stringify(input)});
test('invitation service verifies the caller and refuses staff before any admin mutation',async t=>{
 const writes=[];t.mock.method(globalThis,'fetch',async(url,options={})=>{if(options.method&&options.method!=='GET')writes.push(url);return Response.json(String(url).endsWith('/auth/v1/user')?{id:'staff'}:[{role:'staff',active:true,team_id:'team'}])});
 assert.equal((await handler(request({action:'invite'}))).status,403);assert.equal(writes.length,0);
});
test('owner invitation creates only staff membership with validated permissions and fixed redirect',async t=>{
 const writes=[];let authRead=0;t.mock.method(globalThis,'fetch',async(url,options={})=>{const u=new URL(url);if(u.pathname==='/auth/v1/user')return Response.json({id:'owner'});if(u.pathname==='/auth/v1/admin/users')return Response.json({users:[]});if(u.pathname.endsWith('crm_memberships')&&(!options.method||options.method==='GET')){authRead++;return Response.json(authRead===1?[{role:'owner',active:true,team_id:'team'}]:[])}if(options.method==='POST'){const body=JSON.parse(options.body);writes.push({path:u.pathname,body});if(u.pathname==='/auth/v1/admin/generate_link')return Response.json({user:{id:'new-staff'},properties:{action_link:'https://test.supabase.co/auth/v1/verify?token=TEST'}});return Response.json([{user_id:'new-staff'}])}return Response.json([])});
 const r=await handler(request({action:'invite',name:'Employee',email:'employee@example.com',active:true,permissions:staffDefaults,role:'owner',delivery:'link'}));assert.equal(r.status,200);assert.ok((await r.json()).invitationUrl.includes('token=TEST'));
 const membership=writes.find(x=>x.path.endsWith('crm_memberships'));assert.equal(membership.body.role,'staff');assert.equal(membership.body.team_id,'team');assert.equal(writes.find(x=>x.path.endsWith('generate_link')).body.redirect_to,'https://holiday-host-crm.holidayhost07.workers.dev/?auth=invite');
});
test('employee management cannot suspend or alter the owner account',async t=>{
 let count=0,writes=0;t.mock.method(globalThis,'fetch',async(url,options={})=>{if(options.method&&options.method!=='GET')writes++;if(String(url).endsWith('/auth/v1/user'))return Response.json({id:'owner'});count++;return Response.json([{role:'owner',active:true,team_id:'team',user_id:'00000000-0000-0000-0000-000000000001'}])});
 const r=await handler(request({action:'update',userId:'00000000-0000-0000-0000-000000000001',name:'Owner',active:false,permissions:{}}));assert.equal(r.status,403);assert.equal(writes,0);
});
