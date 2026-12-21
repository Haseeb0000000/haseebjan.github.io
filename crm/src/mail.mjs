// Server-only SMTP2GO configuration. No credentials or customer data are returned to the browser.
export const mailEnabled=env=>typeof env.SMTP2GO_API_KEY==='string'&&env.SMTP2GO_API_KEY.length>0&&env.SMTP2GO_ENABLED==='true';
// A successful HTTP status alone does not establish acceptance: inspect provider counters and ID.
export function providerAccepted(response,payload){
 if(!response?.ok)return false;
 const data=payload?.data;
 if(!data||data.error||data.error_code||data.failed!==undefined&&Number(data.failed)!==0||Array.isArray(data.failures)&&data.failures.length)return false;
 return Number(data.succeeded)===1||typeof data.email_id==='string'&&data.email_id.trim().length>0;
}
const sender='The Holiday Host <care@theholidayhost.in>';
const recipient='holidayhost07@gmail.com';
export async function notifyWebsiteEnquiry(env,id,now=new Date()){
 if(!mailEnabled(env)||!env.WEBSITE_INBOX)return false;
 try{
  // Bound automatic notifications to 20 per UTC day (the provider's free limit is 1,000/month).
  const day=now.toISOString().slice(0,10);
  const count=await env.WEBSITE_INBOX.prepare('SELECT COUNT(*) AS n FROM website_inbox WHERE received_at>=? AND received_at<?').bind(day+'T00:00:00.000Z',new Date(Date.parse(day+'T00:00:00.000Z')+86400000).toISOString()).first();
  if(!Number.isSafeInteger(count?.n)||count.n<1||count.n>20)return false;
  const result=await fetch('https://api.smtp2go.com/v3/email/send',{
   method:'POST',headers:{'Content-Type':'application/json','X-Smtp2go-Api-Key':env.SMTP2GO_API_KEY},
   body:JSON.stringify({sender,to:[recipient],subject:'New website enquiry — The Holiday Host',text_body:'A new verified enquiry is waiting for review in the private CRM. Sign in to https://holiday-host-crm.holidayhost07.workers.dev/ and open Leads → Import enquiries → Open website inbox.\nReference: '+id}),
   signal:AbortSignal.timeout(7000)
  });
  if(!result.ok)return false;
  const payload=await result.json();
  return providerAccepted(result,payload);
 }catch{return false}
}
