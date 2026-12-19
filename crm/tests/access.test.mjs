import test from 'node:test';
import assert from 'node:assert/strict';
import {canAccess,canViewSection,moduleFor,validateEmployee,staffDefaults} from '../public/access.mjs';
import {handle} from '../src/worker.mjs';
test('employee permissions distinguish reading, editing, suspension and owner-only controls',()=>{
 const staff={role:'staff',active:true,permissions:{enquiries:'view',quotes:'none',itineraries:'edit',assistant:'edit'}};
 assert.equal(canAccess(staff,'enquiries'),true);assert.equal(canAccess(staff,'enquiries',true),false);assert.equal(canAccess(staff,'quotes'),false);
 for(const area of ['payments','reports','settings','employees','activity'])assert.equal(canAccess({...staff,permissions:{[area]:'edit'}},area),false);
 assert.equal(canAccess({...staff,active:false},'itineraries'),false);assert.equal(canViewSection(staff,'customers'),true);assert.equal(canViewSection(staff,'quotes'),false);
 assert.equal(moduleFor('documents',{recordType:'travel-itinerary'}),'itineraries');assert.equal(moduleFor('interactions'),'enquiries');
 assert.equal(canAccess({role:'owner'},'employees',true),true);
});
test('invitations reject unknown access keys and broken workflow dependencies',()=>{
 const input={name:'Employee',email:'employee@example.com',active:true,permissions:staffDefaults};
 assert.doesNotThrow(()=>validateEmployee(input));assert.throws(()=>validateEmployee({...input,permissions:{...staffDefaults,employees:'edit'}}));
 assert.throws(()=>validateEmployee({...input,permissions:{itineraries:'edit'}}));assert.throws(()=>validateEmployee({...input,permissions:{enquiries:'view',assistant:'edit'}}));
 assert.equal(validateEmployee({...input,permissions:{enquiries:'view'}}).permissions.quotes,'none');
});
const env={SUPABASE_URL:'https://test.supabase.co',SUPABASE_PUBLISHABLE_KEY:'test',ASSETS:{fetch:async()=>new Response('asset')}};
const req=(path,body)=>new Request('https://crm.example/api/'+path,{method:body?'POST':'GET',headers:{cookie:'hh_access=test',Origin:'https://crm.example','Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
test('staff cannot invoke employee management even through a direct API call',async t=>{
 let edgeCalls=0;t.mock.method(globalThis,'fetch',async input=>{const url=new URL(input);if(url.pathname==='/auth/v1/user')return Response.json({id:'staff'});if(url.pathname.includes('crm_memberships'))return Response.json([{role:'staff',team_id:'team',active:true,permissions:{enquiries:'view'}}]);if(url.pathname.includes('functions'))edgeCalls++;return Response.json([])});
 const r=await handle(req('team',{action:'invite',email:'x@example.com'}),env);assert.equal(r.status,403);assert.equal(edgeCalls,0);
});
test('view-only staff cannot save and restricted tables are not requested',async t=>{
 const tables=[];t.mock.method(globalThis,'fetch',async input=>{const url=new URL(input);if(url.pathname==='/auth/v1/user')return Response.json({id:'staff'});if(url.pathname.includes('crm_memberships'))return Response.json([{role:'staff',team_id:'team',active:true,permissions:{enquiries:'view'}}]);tables.push(url.pathname);return Response.json([])});
 assert.equal((await handle(req('records/enquiries',{name:'Changed',travellers:2}),env)).status,403);
 const r=await handle(req('records'),env);assert.equal(r.status,200);assert.deepEqual(tables,['/rest/v1/crm_enquiries','/rest/v1/crm_interactions']);assert.deepEqual((await r.json()).quotes,[]);
});
test('suspension rejects an existing authenticated session before loading records',async t=>{
 t.mock.method(globalThis,'fetch',async input=>new URL(input).pathname==='/auth/v1/user'?Response.json({id:'staff'}):Response.json([{role:'staff',team_id:'team',active:false,permissions:staffDefaults}]));
 assert.equal((await handle(req('records'),env)).status,403);
});
