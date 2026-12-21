import {canAccess} from '../public/access.mjs';
import {boundedFile,checkFile} from './files.mjs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const tokenPattern=/^[0-9a-f]{64}$/;
const hex=b=>[...b].map(x=>x.toString(16).padStart(2,'0')).join('');
export async function hashToken(token){return hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))));}
const newToken=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const nameFor=(request,ext)=>{try{return decodeURIComponent(request.headers.get('x-file-name')||'document.'+ext).replace(/[\r\n/\\]/g,' ').slice(0,180)||'document.'+ext;}catch{return 'document.'+ext;}};
const query=(env,sql,...params)=>env.WEBSITE_INBOX.prepare(sql).bind(...params);
export async function customerUploadAdmin(request,env,identity,{findRecord,upstream,fail,json}){
 const match=new URL(request.url).pathname.match(/^\/api\/customer-upload\/([0-9a-f-]{36})\/(create|status|revoke|attach)$/i);
 if(!match||request.method!=='POST'||!uuid.test(match[1]))fail(404,'Not found.');
 if(!env.WEBSITE_INBOX||env.FILES_ENABLED!=='true')fail(503,'Private uploads are not configured.');
 if(!canAccess(identity,'documents',true))fail(403,'Document edit access required.');
 const [,id,action]=match,doc=await findRecord(env,'documents',id,identity);
 if(doc.recordType==='travel-itinerary')fail(400,'Choose a document request, not an itinerary.');
 const team=identity.team_id,bucket=env.CRM_DOCUMENT_BUCKET||'crm-documents';
 const current=await query(env,'SELECT * FROM customer_upload_requests WHERE doc_id=? AND team_id=?',id,team).first();
 if(action==='status')return json({state:current?.state||'none',expiresAt:current?.expires_at||null,fileName:current?.state==='uploaded'?current.file_name:null});
 if(action==='revoke'){
  if(current?.state==='uploading'||current?.state==='uploaded')fail(409,'A file is being uploaded or awaits review.');
  await query(env,"UPDATE customer_upload_requests SET state='revoked', signed_token='' WHERE doc_id=? AND team_id=? AND state IN ('open','failed')",id,team).run();return json({ok:true});
 }
 if(doc.objectPath)fail(409,'A file is already attached.');
 if(action==='create'){
  if(doc.status!=='Requested')fail(400,'Mark this checklist item Requested first.');
  if(['uploading','uploaded','attached'].includes(current?.state))fail(409,'Review or attach the existing customer file.');
  const token=newToken(),tokenHash=await hashToken(token),objectPath=team+'/'+crypto.randomUUID(),expiry=Date.now()+90*60*1000;
  const r=await fetch(env.SUPABASE_URL+'/storage/v1/object/upload/sign/'+bucket+'/'+objectPath,{method:'POST',headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+identity.token,'Content-Type':'application/json','x-upsert':'false'},body:'{}',signal:AbortSignal.timeout(15000)});
  if(!r.ok)fail(502,'Could not create a private upload link.');
  const response=await r.json();let signedToken=response.token;
  if(!signedToken&&response.url){try{signedToken=new URL(response.url,env.SUPABASE_URL).searchParams.get('token')}catch{}}
  if(typeof signedToken!=='string'||signedToken.length<20||signedToken.length>4096)fail(502,'Storage returned an invalid upload credential.');
  const result=await query(env,"INSERT INTO customer_upload_requests(doc_id,team_id,token_hash,object_path,signed_token,expires_at,state) VALUES(?,?,?,?,?,?,'open') ON CONFLICT(doc_id) DO UPDATE SET token_hash=excluded.token_hash,object_path=excluded.object_path,signed_token=excluded.signed_token,expires_at=excluded.expires_at,state='open',file_name=NULL,media_type=NULL,size=NULL WHERE customer_upload_requests.team_id=excluded.team_id AND customer_upload_requests.state IN ('open','failed','revoked')",id,team,tokenHash,objectPath,signedToken,expiry).run();
  if(result.meta?.changes!==1)fail(409,'Another request was created or a file is awaiting review.');
  return json({url:new URL('/upload.html#'+token,request.url).href,expiresAt:expiry});
 }
 if(current?.state!=='uploaded'||!current.object_path.startsWith(team+'/'))fail(409,'No completed upload is awaiting review.');
 // Fresh row/version avoids overwriting staff changes; a successful attachment is never overwritten.
 const rows=await upstream(env,'/rest/v1/crm_documents?id=eq.'+id+'&archived=eq.false&select=id,data,updated_at',{},identity.token),row=rows?.[0];
 if(!row||row.data?.objectPath)fail(409,'The document already has a file or was archived.');
 const data={...row.data,objectPath:current.object_path,fileName:current.file_name,mediaType:current.media_type,size:current.size,status:'Received'};
 const changed=await upstream(env,'/rest/v1/crm_documents?id=eq.'+id+'&updated_at=eq.'+encodeURIComponent(row.updated_at),{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({data})},identity.token);
 if(!changed?.length)fail(409,'The record changed. Refresh before attaching.');
 await query(env,"UPDATE customer_upload_requests SET state='attached',signed_token='' WHERE doc_id=? AND team_id=? AND state='uploaded'",id,team).run();return json({ok:true});
}
export async function customerUploadPublic(request,env,{json}){
 const url=new URL(request.url);
 if(request.method!=='POST'||request.headers.get('origin')!==url.origin)return json({error:'Request not permitted.'},403);
 if(!env.WEBSITE_INBOX||!env.AUTH_RATE_LIMITER||env.FILES_ENABLED!=='true')return json({error:'Upload service unavailable.'},503);
 const token=request.headers.get('x-upload-token');if(!tokenPattern.test(token||''))return json({error:'Invalid or expired upload link.'},404);
 if(!(await env.AUTH_RATE_LIMITER.limit({key:'customer-upload:'+ (request.headers.get('cf-connecting-ip')||'unknown')})).success)return json({error:'Please wait before trying again.'},429);
 const hash=await hashToken(token),r=await query(env,'SELECT * FROM customer_upload_requests WHERE token_hash=?',hash).first();
 if(!r||r.expires_at<Date.now()||r.state!=='open')return json({error:'This link has expired or already been used. Ask The Holiday Host for a new one.'},410);
 let bytes,extension;const type=request.headers.get('content-type')?.split(';')[0];
 try{bytes=await boundedFile(request);extension=checkFile(bytes,type)}catch(error){return json({error:error.message},400);}
 const claim=await query(env,"UPDATE customer_upload_requests SET state='uploading' WHERE token_hash=? AND state='open' AND expires_at>=?",hash,Date.now()).run();
 if(claim.meta?.changes!==1)return json({error:'This link is no longer available.'},409);
 try{
 const bucket=env.CRM_DOCUMENT_BUCKET||'crm-documents',path=env.SUPABASE_URL+'/storage/v1/object/upload/sign/'+bucket+'/'+r.object_path+'?token='+encodeURIComponent(r.signed_token);
 const response=await fetch(path,{method:'PUT',headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,'Content-Type':type,'x-upsert':'false'},body:bytes,signal:AbortSignal.timeout(30000)});
 if(!response.ok){await query(env,"UPDATE customer_upload_requests SET state='failed',signed_token='' WHERE token_hash=?",hash).run();return json({error:'Upload failed. Ask the team for a fresh link.'},502);}
 await query(env,"UPDATE customer_upload_requests SET state='uploaded',signed_token='',file_name=?,media_type=?,size=? WHERE token_hash=? AND state='uploading'",nameFor(request,extension),type,bytes.byteLength,hash).run();
 return json({ok:true});
 }catch{return json({error:'Upload status is uncertain. Contact the team before sending again.'},502);}
}
