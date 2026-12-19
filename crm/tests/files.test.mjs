import test from 'node:test';
import assert from 'node:assert/strict';
import {filesRoute} from '../src/files.mjs';
const id='00000000-0000-4000-8000-000000000088';
function fixture(t,member={role:'owner',team_id:'team'}){
 let doc={id,status:'Requested'},sent=[],updated;
 t.mock.method(globalThis,'fetch',async(url,options)=>{sent.push({url,options});return Response.json(url.includes('/object/sign/')?{signedURL:'/object/sign/crm-documents/team/file.pdf?token=test'}:{Key:'private'});});
 const env={FILES_ENABLED:'true',SUPABASE_URL:'https://test.supabase.co',SUPABASE_PUBLISHABLE_KEY:'public-test'};
 const helpers={findRecord:async()=>doc,upstream:async(e,p,o)=>{updated=JSON.parse(o.body).data;doc={...updated,id};},fail:(status,message)=>{throw Object.assign(Error(message),{status});},json:Response.json};
 const request=(action,body='%PDF-1.7\nsample',type='application/pdf')=>new Request('https://crm.test/api/files/'+id+'/'+action,{method:'POST',headers:{'Content-Type':type,'X-File-Name':'example.pdf'},body});
 return {call:(...args)=>filesRoute(request(...args),env,{token:'user-token',...member},helpers),sent,get updated(){return updated},setDoc:d=>{doc=d}};
}
test('private file upload preserves metadata, refuses replacement and signs only private attached files',async t=>{
 const f=fixture(t);assert.equal((await f.call('upload')).status,200);
 assert.match(f.updated.objectPath,/^team\//);assert.equal(f.updated.status,'Received');
 assert.equal(f.sent[0].options.headers.Authorization,'Bearer user-token');
 await assert.rejects(()=>f.call('upload'),e=>e.status===409);
 assert.match((await (await f.call('download')).json()).url,/storage\/v1\/object\/sign\//);
 f.setDoc({objectPath:'another-team/private.pdf'});
 await assert.rejects(()=>f.call('download'),e=>e.status===404);
});
test('file route rejects disguised content, oversize uploads and view-only uploads',async t=>{
 const f=fixture(t);
 await assert.rejects(()=>f.call('upload','<html>bad</html>'),e=>e.status===400);
 await assert.rejects(()=>f.call('upload','x'.repeat(8*1024*1024+1)),e=>e.status===400);
 assert.equal(f.sent.length,0);
});
test('view-only document permission never reaches storage upload',async t=>{
 const f=fixture(t,{role:'staff',team_id:'team',permissions:{documents:'view'}});
 await assert.rejects(()=>f.call('upload'),e=>e.status===403);
 assert.equal(f.sent.length,0);
});
