import {notifyWebsiteEnquiry} from './mail.mjs';
import {parseWebsiteEnquiry} from '../public/website-intake.mjs';
import {canAccess} from '../public/access.mjs';
const origins=new Set(['https://theholidayhost.in','https://www.theholidayhost.in']);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const cors=origin=>({'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type','Vary':'Origin'});
export async function websiteIntake(request,env,{body,json}){
 const origin=request.headers.get('origin');
 if(!origins.has(origin))return json({error:'Forbidden'},403);
 const reply=(value,status=200)=>json(value,status,cors(origin));
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{...cors(origin),'Cache-Control':'no-store'}});
 if(request.method!=='POST')return reply({error:'Method not allowed'},405);
 if(!env.WEBSITE_INBOX||!env.WEBSITE_TURNSTILE_SECRET||!env.AUTH_RATE_LIMITER)return reply({error:'Intake unavailable'},503);
 try{
  if(!(await env.AUTH_RATE_LIMITER.limit({key:'website:'+ (request.headers.get('cf-connecting-ip')||'unknown')})).success)return reply({error:'Please try again later'},429);
  const input=await body(request);
  if(typeof input.requestId!=='string'||!uuid.test(input.requestId)||typeof input.token!=='string'||!input.token||input.token.length>2048||typeof input.message!=='string'||input.contactConsent!==true)return reply({error:'Invalid enquiry'},400);
  let row;try{row=parseWebsiteEnquiry(input.message)}catch{return reply({error:'Invalid enquiry'},400)}
  const tokenHash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(input.token))),b=>b.toString(16).padStart(2,'0')).join('');
  // A successfully stored, exact retry is safe; different IDs may not reuse a token.
  const prior=await env.WEBSITE_INBOX.prepare('SELECT id,token_hash FROM website_inbox WHERE id=?').bind(input.requestId).first();
  if(prior?.token_hash===tokenHash)return reply({ok:true});
  if(prior)return reply({error:'Duplicate request'},409);
  const verification=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',body:new URLSearchParams({secret:env.WEBSITE_TURNSTILE_SECRET,response:input.token,idempotency_key:input.requestId}),signal:AbortSignal.timeout(8000)});
  if(!verification.ok)return reply({error:'Verification unavailable'},503);
  const checked=await verification.json();
  if(checked.success!==true||checked.action!=='website_enquiry'||checked.hostname!==new URL(origin).hostname)return reply({error:'Verification failed'},403);
  const result=await env.WEBSITE_INBOX.prepare('INSERT INTO website_inbox(id,token_hash,payload,received_at) VALUES(?,?,?,?) ON CONFLICT DO NOTHING').bind(input.requestId,tokenHash,JSON.stringify(row),new Date().toISOString()).run();
  if(result.meta.changes===1)await notifyWebsiteEnquiry(env,input.requestId);
  if(result.meta.changes!==1){const existing=await env.WEBSITE_INBOX.prepare('SELECT id,token_hash FROM website_inbox WHERE id=?').bind(input.requestId).first();if(existing?.token_hash!==tokenHash)return reply({error:'Duplicate request'},409)}
  return reply({ok:true},201);
 }catch{return reply({error:'Intake temporarily unavailable'},503)}
}
export async function websiteInbox(request,env,identity,{json,fail,upstream}){
 if(identity.team_id!==env.WEBSITE_TEAM_ID||!canAccess(identity,'enquiries',true))fail(403,'Lead edit permission is required.');
 if(!env.WEBSITE_INBOX)fail(503,'Website inbox is not connected.');
 const path=new URL(request.url).pathname;
 if(path==='/api/website-inbox'&&request.method==='GET'){
  const page=await env.WEBSITE_INBOX.prepare('SELECT id,payload,received_at FROM website_inbox WHERE imported_at IS NULL ORDER BY received_at,id LIMIT 50').all();
  return json({entries:page.results.map(r=>({id:r.id,receivedAt:r.received_at,lead:JSON.parse(r.payload)}))});
 }
 const match=path.match(/^\/api\/website-inbox\/([0-9a-f-]+)\/import$/i);
 if(request.method!=='POST'||!match||!uuid.test(match[1]))fail(404,'Not found.');
 const id=match[1],entry=await env.WEBSITE_INBOX.prepare('SELECT payload,imported_at FROM website_inbox WHERE id=?').bind(id).first();
 if(!entry)fail(404,'Enquiry not found.');
 if(entry.imported_at)return json({ok:true,id,replayed:true});
 // Use the inbox UUID as the lead ID to make interrupted imports and concurrent clicks idempotent.
 const prior=await upstream(env,'/rest/v1/crm_enquiries?id=eq.'+id+'&team_id=eq.'+encodeURIComponent(identity.team_id)+'&select=id',{},identity.token);
 if(!prior.length){
  const data=JSON.parse(entry.payload);
  data.marketingConsent=false;
  await upstream(env,'/rest/v1/crm_enquiries?on_conflict=id',{method:'POST',headers:{Prefer:'resolution=ignore-duplicates,return=minimal'},body:JSON.stringify({id,team_id:identity.team_id,created_by:identity.user.id,data})},identity.token);
  const saved=await upstream(env,'/rest/v1/crm_enquiries?id=eq.'+id+'&team_id=eq.'+encodeURIComponent(identity.team_id)+'&select=id',{},identity.token);
  if(!saved.length)fail(409,'Could not confirm the saved enquiry. Please retry.');
 }
 // Keep only a non-personal delivery receipt, never a second copy of imported contact details.
 await env.WEBSITE_INBOX.prepare("UPDATE website_inbox SET imported_at=?,payload='{}' WHERE id=? AND imported_at IS NULL").bind(new Date().toISOString(),id).run();
 return json({ok:true,id});
}
