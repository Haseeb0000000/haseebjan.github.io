import {buildAttachment} from './proposal-pdf.mjs';
import {isTrainingRecord} from '../public/workspace-scope.mjs';
import {canAccess} from '../public/access.mjs';
import {mailEnabled,providerAccepted} from './mail.mjs';
import {validToken,localDay} from './reminders.mjs';
const fixedSender='The Holiday Host <care@theholidayhost.in>';
const emailPattern=/^[^\s@?&#<>,;]+@[^\s@?&#<>,;]+\.[^\s@?&#<>,;]+$/;
export function validMessage(input){
 return typeof input?.subject==='string'&&input.subject.trim().length>0&&input.subject.length<=150&&!/[\r\n]/.test(input.subject)&&typeof input.text==='string'&&input.text.trim().length>0&&input.text.length<=5000&&input.reviewed===true&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.requestId||'');
}
const safeCode=value=>/^[A-Za-z0-9_.-]{1,100}$/.test(String(value||''))?String(value):null;
async function deliver(env,to,subject,text,attachment){
 try{const r=await fetch('https://api.smtp2go.com/v3/email/send',{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json','X-Smtp2go-Api-Key':env.SMTP2GO_API_KEY},body:JSON.stringify({sender:fixedSender,to:[to],subject,text_body:text,fastaccept:false,...(attachment?{attachments:[{filename:attachment.filename,fileblob:attachment.fileblob,mimetype:attachment.mimetype}]}:{})}),signal:AbortSignal.timeout(7000)});const data=await r.json().catch(()=>null);return {accepted:providerAccepted(r,data),uncertain:r.ok&&!providerAccepted(r,data)&&!data?.data?.error&&!data?.data?.error_code&&!(Number(data?.data?.failed)>0),providerHttpStatus:r.status,providerCode:safeCode(data?.data?.error_code)};}catch{return {accepted:false,uncertain:true,providerCode:'PROVIDER_UNREACHABLE'};}
}
export async function customerMailRoute(request,env,identity,{findRecord,body,json,fail}){
 if(request.method!=='POST')fail(405,'Method not allowed.');
 if(!mailEnabled(env)||!env.WEBSITE_INBOX)fail(503,'Email delivery is not configured.');
 if(!canAccess(identity,'enquiries',true))fail(403,'Lead edit access is required to send customer email.');
 const input=await body(request);if(input.action!=='preview-attachment'&&!validMessage(input))fail(400,'Review the subject and message, then confirm that this is a transactional email.');
 if(input.bookingId&&identity.role!=='owner')fail(403,'Only an owner can send a payment reminder.');
 const lead=await findRecord(env,'enquiries',input.leadId,identity);
 if(isTrainingRecord(lead))fail(400,'Training enquiries cannot send customer email.');
 const to=String(lead.email||'').trim();if(!emailPattern.test(to)||to.length>254)fail(400,'This lead does not have a valid email address.');
 const attachment=input.attachment?await buildAttachment(env,identity,lead,input.attachment,{findRecord,fail}):null;
 if(input.action==='preview-attachment'){if(!attachment)fail(400,'Select an attachment.');return json({filename:attachment.filename,preview:attachment.preview,fingerprint:attachment.fingerprint,fileblob:attachment.fileblob});}
 if(attachment&&attachment.fingerprint!==input.attachment.fingerprint)fail(409,'Travel details or recipient changed. Preview the attachment again.');
 if(input.bookingId){const b=await findRecord(env,'bookings',input.bookingId,identity);if(b.enquiryId!==lead.id||['Cancelled','Completed'].includes(b.status))fail(400,'The booking is not active for this customer.');}
 const db=env.WEBSITE_INBOX,now=Date.now(),day=new Date(now).toISOString().slice(0,10);
 const prior=await db.prepare('SELECT state FROM customer_mail_attempts WHERE request_id=? AND team_id=? AND lead_id=?').bind(input.requestId,identity.team_id,lead.id).first();
 if(prior)return json({ok:prior.state==='accepted',state:prior.state,duplicate:true},prior.state==='accepted'?200:409);
 const recent=await db.prepare('SELECT COUNT(*) AS n FROM customer_mail_attempts WHERE team_id=? AND lead_id=? AND created_at>=?').bind(identity.team_id,lead.id,now-86400000).first();
 if(recent?.n>=3)fail(429,'This customer has reached the daily reminder limit.');
 const reserve=await db.prepare("INSERT INTO crm_mail_budget(day,attempts,customer_attempts) VALUES(?,1,1) ON CONFLICT(day) DO UPDATE SET attempts=attempts+1,customer_attempts=customer_attempts+1 WHERE customer_attempts<5 AND attempts<20").bind(day).run();
 if(reserve.meta?.changes!==1)fail(429,'The CRM has reached its five-customer-email daily allowance. Use Gmail manually if urgent.');
 const claim=await db.prepare("INSERT OR IGNORE INTO customer_mail_attempts(request_id,team_id,lead_id,created_at,state) VALUES(?,?,?,?,'attempted')").bind(input.requestId,identity.team_id,lead.id,now).run();
 if(claim.meta?.changes!==1)fail(409,'This send request has already been attempted.');
 const {accepted,uncertain}=await deliver(env,to,input.subject.trim(),input.text.trim(),attachment);
 await db.prepare('UPDATE customer_mail_attempts SET state=? WHERE request_id=?').bind(accepted?'accepted':uncertain?'attempted':'failed',input.requestId).run();
 return json({ok:accepted,state:accepted?'accepted':uncertain?'attempted':'failed',message:accepted?'Accepted by SMTP2GO for delivery.':'Email delivery could not be confirmed. Check SMTP2GO before retrying.'},accepted||uncertain?200:502);
}
export async function testSignature(day,secret){const enc=new TextEncoder(),key=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);return [...new Uint8Array(await crypto.subtle.sign('HMAC',key,enc.encode('mail-test|'+day)))].map(b=>b.toString(16).padStart(2,'0')).join('');}
export async function testMailRoute(request,env,{json}){
 const attempt=new URL(request.url).searchParams.get('attempt')||'';
 if(!['','retry','rotated'].includes(attempt))return json({error:'Unknown test attempt.'},400);
 if(request.method!=='POST'||!env.REMINDER_HOOK_SECRET||!await validToken(request.headers.get('x-holiday-host-test-signature'),await testSignature((attempt?attempt+'|':'')+localDay(new Date()),env.REMINDER_HOOK_SECRET)))return json({error:'Not authorised.'},403);
 if(!mailEnabled(env)||!env.WEBSITE_INBOX)return json({error:'Mail not configured.'},503);
 const day=localDay(new Date())+(attempt?'|'+attempt:''),db=env.WEBSITE_INBOX;
 const result=await db.prepare("INSERT OR IGNORE INTO crm_mail_tests(day,state) VALUES(?,'attempted')").bind(day).run();
 if(result.meta?.changes!==1)return json({ok:false,error:'A test was already attempted today.'},409);
 const resultMail=await deliver(env,'holidayhost07@gmail.com','TEST — The Holiday Host CRM email delivery','This is a clearly labelled test of the CRM email service. No customer was contacted and no booking was created. The Holiday Host.');
 await db.prepare('UPDATE crm_mail_tests SET state=? WHERE day=?').bind(resultMail.accepted?'accepted':resultMail.uncertain?'attempted':'failed',day).run();
 return json({ok:resultMail.accepted,providerHttpStatus:resultMail.providerHttpStatus||null,providerCode:resultMail.providerCode},resultMail.accepted?200:502);
}

// Signed non-sending diagnostic: compare both documented auth formats without a recipient.
// Classify provider messages; never return raw errors, secret values, or customer information.
export function classifyProviderError(data){
 const message=String(data?.data?.error||data?.data?.message||'').toLowerCase();
 if(/parse|invalid json|json payload|malformed json|expecting value/.test(message))return 'JSON_PARSE';
 if(/recipient|\bto\b.*required|\bto\b.*empty|\bto\b.*invalid/.test(message))return 'RECIPIENT_VALIDATION';
 if(/api.?key|authentication|unauthori[sz]ed/.test(message))return 'AUTHENTICATION';
 if(/sender|domain|from address/.test(message))return 'SENDER_VALIDATION';
 if(/permission|endpoint|forbidden/.test(message))return 'PERMISSION';
 if(/content.type|header/.test(message))return 'REQUEST_HEADERS';
 if(/limit|quota|rate/.test(message))return 'LIMIT';
 return 'UNCLASSIFIED';
}
export async function mailDiagnosticRoute(request,env,{json}){
 if(request.method!=='POST'||!env.REMINDER_HOOK_SECRET||!await validToken(request.headers.get('x-holiday-host-test-signature'),await testSignature('diagnostic|'+localDay(new Date()),env.REMINDER_HOOK_SECRET)))return json({error:'Not authorised.'},403);
 if(!mailEnabled(env))return json({status:'not-configured'},503);
 const result=[];
 for(const auth of ['header','body']){
  try{
   const payload={sender:'care@theholidayhost.in',to:[],subject:'Validation only',text_body:'No recipient; do not send.'};
   const headers={'Content-Type':'application/json','Accept':'application/json'};
   if(auth==='header')headers['X-Smtp2go-Api-Key']=env.SMTP2GO_API_KEY;else payload.api_key=env.SMTP2GO_API_KEY;
   const r=await fetch('https://api.smtp2go.com/v3/email/send',{method:'POST',headers,body:new TextEncoder().encode(JSON.stringify(payload)),signal:AbortSignal.timeout(7000)});
   const data=await r.json().catch(()=>null);
   result.push({auth,providerHttpStatus:r.status,providerCode:safeCode(data?.data?.error_code),classification:classifyProviderError(data)});
  }catch{result.push({auth,classification:'PROVIDER_UNREACHABLE'});}
 }
 return json({result});
}
