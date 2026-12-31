import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import {customerPortalAdmin,customerPortalPublic} from '../src/customer-portal.mjs';
import {makePdf,buildAttachment} from '../src/proposal-pdf.mjs';
import {customerMailRoute} from '../src/customer-mail.mjs';
const lead={id:'00000000-0000-0000-0000-000000000001',destination:'Kashmir',travellers:2,email:'training@example.invalid'};
const quote={id:'00000000-0000-0000-0000-000000000002',enquiryId:lead.id,title:'Deluxe escape',status:'Sent',revision:3,items:[{label:'PRIVATE COST',qty:1,rate:15000}],margin:20,validUntil:'2099-01-01',notes:'PRIVATE NOTE'};
const itinerary={id:'00000000-0000-0000-0000-000000000003',enquiryId:lead.id,recordType:'travel-itinerary',reviewStatus:'Ready to share',title:'Kashmir holiday',days:[{title:'Arrival',description:'Welcome to Srinagar.',activities:'Shikara (Optional)'}]};
const owner={role:'owner',team_id:'team'},staff={role:'staff',team_id:'team',permissions:{enquiries:'edit',quotes:'edit',itineraries:'edit'}};
const json=(v,status=200)=>Response.json(v,{status}),fail=(status,msg)=>{throw Object.assign(Error(msg),{status});};
const funcs={json,fail,body:r=>r.json(),findRecord:async (_,type,id)=>{const r={enquiries:lead,quotes:quote,documents:itinerary}[type];if(r?.id!==id)fail(404,'Not found');return r;}};
function setup(){const db=new DatabaseSync(':memory:');db.exec(fs.readFileSync(new URL('../database/customer-portal-d1.sql',import.meta.url),'utf8'));const env={WEBSITE_INBOX:{prepare:sql=>({bind:(...args)=>({first:async()=>db.prepare(sql).get(...args),all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})})})},AUTH_RATE_LIMITER:{limit:async()=>({success:true})}};return {env,db};}
const origin='https://crm.example';
const request=(path,input={},headers={})=>new Request(origin+path,{method:'POST',headers:{origin,'content-type':'application/json',...headers},body:JSON.stringify(input)});
test('owner grants staff sharing per lead; customer accepts one exact quote revision; response survives revoke',async()=>{
 const {env,db}=setup(),admin=async(action,input={},identity=owner)=>(await customerPortalAdmin(request('/api/customer-portal/'+lead.id+'/'+action,input),env,identity,funcs)).json();
 const selection={itineraryId:itinerary.id,quoteIds:[quote.id],includePayments:false,days:7};
 await assert.rejects(admin('preview',selection,staff),{status:403});
 await admin('grant',{enabled:true});
 await assert.rejects(admin('grant',{enabled:false},staff),{status:403});
 await assert.rejects(admin('preview',{...selection,includePayments:true},staff),{status:403});
 const p=await admin('preview',selection,staff),created=await admin('create',{...selection,fingerprint:p.fingerprint},staff),token=created.url.split('#')[1];
 const pub=(action,input={})=>customerPortalPublic(request('/api/customer-portal/'+action,input,{'x-portal-token':token}),env,{json});
 const shared=await (await pub('view')).json();assert.deepEqual(shared.acceptOptions,[0]);assert.equal(shared.snapshot.quotes[0].revision,3);assert.ok(!JSON.stringify(shared).includes('PRIVATE'));
 assert.equal((await pub('accept',{choice:1,confirmed:true})).status,400);
 assert.equal((await pub('accept',{choice:0,confirmed:true})).status,200);
 assert.equal((await pub('accept',{choice:0,confirmed:true})).status,409);
 const status=await admin('status',{},owner);assert.equal(status.responses[0].quote.revision,3);
 await admin('revoke',{},staff);assert.equal((await pub('view')).status,410);assert.equal((await admin('status')).responses.length,1);
 const own=await admin('preview',selection),ownLink=await admin('create',{...selection,fingerprint:own.fingerprint});
 await assert.rejects(admin('revoke',{},staff),{status:403});await assert.rejects(admin('preview',selection,staff),{status:403});
 await admin('grant',{enabled:false});await assert.rejects(admin('status',{},staff),{status:403});db.close();
});
test('PDF contains only allowlisted customer details and valid xref; unauthorized and stale files blocked',async()=>{
 const {env,db}=setup(),a=await buildAttachment(env,owner,lead,{quoteId:quote.id,itineraryId:itinerary.id},funcs),pdf=atob(a.fileblob);assert.match(pdf,/^%PDF-1.4/);assert.match(pdf,/Shikara/);assert.doesNotMatch(pdf,/PRIVATE/);assert.match(pdf,/INR 18,000.00/);assert.equal(a.filename,'Holiday-Host-Travel-Proposal.pdf');assert.equal(pdf.slice(Number(pdf.match(/startxref\n(\d+)/)[1]),Number(pdf.match(/startxref\n(\d+)/)[1])+4),'xref');
 await assert.rejects(buildAttachment(env,staff,lead,{quoteId:quote.id},funcs),{status:403});assert.throws(()=>makePdf([{text:'नमस्ते'}]),/outside the direct PDF font/);
 db.close();
});
test('direct attachment mail uses provider attachment fields, reviewed fingerprint and one send only',async()=>{
 const {env,db}=setup();db.exec(fs.readFileSync(new URL('../database/customer-workflows-d1.sql',import.meta.url),'utf8'));Object.assign(env,{SMTP2GO_API_KEY:'test-only',SMTP2GO_ENABLED:'true'});
 const attachment={quoteId:quote.id,itineraryId:itinerary.id},call=async input=>customerMailRoute(request('/api/customer-mail',input),env,owner,funcs);
 const preview=await (await call({action:'preview-attachment',leadId:lead.id,attachment})).json();
 let sends=0;const original=globalThis.fetch;globalThis.fetch=async (url,opts)=>{sends++;const payload=JSON.parse(opts.body);assert.equal(payload.to[0],lead.email);assert.equal(payload.attachments[0].mimetype,'application/pdf');assert.equal(payload.attachments[0].fileblob,preview.fileblob);return json({data:{succeeded:1,failed:0}});};
 try{const msg={leadId:lead.id,requestId:crypto.randomUUID(),subject:'Proposal',text:'Please review the attachment.',reviewed:true,attachment:{...attachment,fingerprint:preview.fingerprint}};await assert.rejects(call({...msg,attachment:{...attachment,fingerprint:'stale'}}),{status:409});assert.equal(sends,0);assert.equal((await (await call(msg)).json()).state,'accepted');await call(msg);assert.equal(sends,1);}finally{globalThis.fetch=original;db.close();}
});

test('direct travel PDF preserves itinerary bullets, typography, Latin accents and degree signs',()=>{
 const text='• Shikara ride — 2× travellers · Café at 5°C\n• Gondola (optional) ₹2,000\n“Garden visit” → Srinagar\n✓ Included';
 const pdf=atob(makePdf([{text,heading:false}]));
 assert.match(pdf,/\/WinAnsiEncoding/);
 assert.match(pdf,/\\225 Shikara ride/); // Windows-1252 bullet
 assert.match(pdf,/\\227/); // em dash
 assert.match(pdf,/Caf\\351/); // accented Latin letter
 assert.match(pdf,/5\\260C/); // degree sign
 assert.match(pdf,/INR 2,000/);
 assert.match(pdf,/\[Yes\] Included/);
 assert.match(pdf,/Gondola \\\(optional\\\)/);
});
