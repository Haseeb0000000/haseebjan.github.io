import {mailEnabled} from './mail.mjs';
const fields=['newLeads','followups','payments','missingPaymentDates','documents'];
const inbox='holidayhost07@gmail.com',sender='The Holiday Host <care@theholidayhost.in>';
export const localDay=now=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
export async function validToken(provided,expected){
 if(typeof provided!=='string'||typeof expected!=='string'||!expected||provided.length>256)return false;
 const enc=new TextEncoder();const [a,b]=await Promise.all([provided,expected].map(v=>crypto.subtle.digest('SHA-256',enc.encode(v))));
 const x=new Uint8Array(a),y=new Uint8Array(b);let diff=0;for(let i=0;i<x.length;i++)diff|=x[i]^y[i];return diff===0;
}
export async function digestSignature(input,secret){
 const enc=new TextEncoder(),key=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const bytes=new Uint8Array(await crypto.subtle.sign('HMAC',key,enc.encode([input.date,...fields.map(k=>input[k])].join('|'))));
 return [...bytes].map(b=>b.toString(16).padStart(2,'0')).join('');
}
export function validDigest(input,now){
 return input&&input.date===localDay(now)&&fields.every(k=>Number.isSafeInteger(input[k])&&input[k]>=0&&input[k]<=1000000);
}
export async function sendReminder(env,input,now=new Date()){
 if(!mailEnabled(env)||!env.WEBSITE_INBOX)return {ok:false,status:503};
 if(!validDigest(input,now))return {ok:false,status:400};
 if(!fields.some(k=>input[k]>0))return {ok:true,status:200,skipped:true};
 // D1 atomic claim makes one attempt per India day. Do not retry ambiguous sends.
 const result=await env.WEBSITE_INBOX.prepare('INSERT OR IGNORE INTO owner_reminder_runs (day, state) VALUES (?, ?)').bind(input.date,'attempted').run();
 if(result.meta?.changes!==1)return {ok:true,status:200,duplicate:true};
 try{
 const r=await fetch('https://api.smtp2go.com/v3/email/send',{method:'POST',headers:{'Content-Type':'application/json','X-Smtp2go-Api-Key':env.SMTP2GO_API_KEY},body:JSON.stringify({sender,to:[inbox],subject:'Daily CRM reminders — The Holiday Host',text_body:['Daily private workspace summary · '+input.date,'New leads needing review: '+input.newLeads,'Follow-ups due or overdue: '+input.followups,'Bookings with balances due: '+input.payments,'Outstanding balances without due dates: '+input.missingPaymentDates,'Document requests: '+input.documents,'Open the private CRM to review: https://holiday-host-crm.holidayhost07.workers.dev/','No customer messages have been sent.'].join('\n')}),signal:AbortSignal.timeout(7000)});
 const data=await r.json();const accepted=r.ok&&data?.data?.succeeded===1&&data?.data?.failed===0;
 await env.WEBSITE_INBOX.prepare('UPDATE owner_reminder_runs SET state=? WHERE day=?').bind(accepted?'accepted':'failed',input.date).run();
 return {ok:accepted,status:accepted?200:502};
 }catch{return {ok:false,status:502};}
}
export async function reminderRoute(request,env,{json,body}){
 if(request.method!=='POST')return json({error:'Method not allowed.'},405);
 const signature=request.headers.get('x-holiday-host-reminder-signature');
 if(!/^[0-9a-f]{64}$/.test(signature||'')||!env.REMINDER_HOOK_SECRET)return json({error:'Not authorised.'},403);
 try{const input=await body(request);if(!validDigest(input,new Date())||!await validToken(signature,await digestSignature(input,env.REMINDER_HOOK_SECRET)))return json({error:'Not authorised.'},403);const r=await sendReminder(env,input);return json({ok:r.ok,skipped:!!r.skipped,duplicate:!!r.duplicate},r.status);}catch{return json({error:'Reminder processing failed.'},500);}
}
