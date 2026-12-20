import {canAccess} from '../public/access.mjs';
const allowed={'application/pdf':['pdf',b=>new TextDecoder().decode(b.slice(0,5))==='%PDF-'],'image/jpeg':['jpg',b=>b[0]===255&&b[1]===216&&b[2]===255],'image/png':['png',b=>[137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v)],'image/webp':['webp',b=>new TextDecoder().decode(b.slice(0,4))==='RIFF'&&new TextDecoder().decode(b.slice(8,12))==='WEBP']};
export function checkFile(bytes,type){if(!allowed[type]||!allowed[type][1](bytes))throw Error('Use a valid PDF, JPEG, PNG or WebP file.');return allowed[type][0];}
export async function boundedFile(request){const reader=request.body?.getReader();if(!reader)throw Error('Choose a file.');const chunks=[];let size=0;for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>8*1024*1024){await reader.cancel();throw Error('Files must be smaller than 8 MB.');}chunks.push(value)}const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length}return bytes;}
export async function filesRoute(request,env,identity,{findRecord,upstream,fail,json}){
 const path=new URL(request.url).pathname,match=path.match(/^\/api\/files\/([0-9a-f-]{36})\/(upload|download)$/i);if(!match||request.method!=='POST')fail(404,'Not found.');if(env.FILES_ENABLED!=='true')fail(503,'Private document storage is not connected yet.');const [,id,action]=match,doc=await findRecord(env,'documents',id,identity),bucket=env.CRM_DOCUMENT_BUCKET||'crm-documents';
 if(action==='upload'){
  if(!canAccess(identity,'documents',true))fail(403,'You have view-only access to documents.');
  if(doc.objectPath)fail(409,'This document already has a file. Add a new checklist record to preserve the earlier version.');
  const type=request.headers.get('content-type')?.split(';')[0];let bytes,extension;try{bytes=await boundedFile(request);extension=checkFile(bytes,type)}catch(error){fail(400,error.message)}
  const objectPath=identity.team_id+'/'+crypto.randomUUID()+'.'+extension;
  let fileName;try{fileName=decodeURIComponent(request.headers.get('x-file-name')||'document.'+extension).replace(/[\r\n/\\]/g,' ').slice(0,180)}catch{fail(400,'Invalid file name.')}
  const response=await fetch(env.SUPABASE_URL+'/storage/v1/object/'+bucket+'/'+objectPath,{method:'POST',headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+identity.token,'Content-Type':type,'x-upsert':'false'},body:bytes,signal:AbortSignal.timeout(30000)});
  if(!response.ok)fail(502,'The file could not be uploaded. Check private storage configuration.');
  const updated={...doc,objectPath,fileName,mediaType:type,size:bytes.byteLength,status:doc.status==='Requested'?'Received':doc.status};delete updated.id;
  await upstream(env,'/rest/v1/crm_documents?id=eq.'+id,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({data:updated})},identity.token);return json({ok:true});
 }
 if(!doc.objectPath?.startsWith(identity.team_id+'/'))fail(404,'No private file is attached.');
 const response=await fetch(env.SUPABASE_URL+'/storage/v1/object/sign/'+bucket+'/'+doc.objectPath,{method:'POST',headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+identity.token,'Content-Type':'application/json'},body:JSON.stringify({expiresIn:300}),signal:AbortSignal.timeout(15000)});if(!response.ok)fail(502,'A download link could not be created.');const result=await response.json(),signed=result.signedURL||result.signedUrl;if(!signed?.startsWith('/object/sign/'))fail(502,'The storage service returned an invalid download link.');return json({url:env.SUPABASE_URL+'/storage/v1'+signed});
}

