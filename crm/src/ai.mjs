import {itinerarySchema} from '../public/sales-domain.mjs';

export function aiSettings(env){
 const provider=env.AI_PROVIDER==='gemini'?'gemini':'openai';
 const model=provider==='gemini'?env.GEMINI_MODEL:env.OPENAI_MODEL;
 const key=provider==='gemini'?env.GEMINI_API_KEY:env.OPENAI_API_KEY;
 return {provider,model,key,enabled:Boolean(env.AI_ENABLED==='true'&&key&&model&&env.AI_RATE_LIMITER)};
}

// Only travel requirements are shared with the free service. Never include CRM
// notes, contacts, conversations, quotations, documents or payment records.
export function geminiTripContext(lead){
 return {destination:lead.destination,start:lead.start,travellers:lead.travellers,
  durationDays:lead.durationDays,childCount:lead.childCount,travelType:lead.travelType,
  hotelPreference:lead.hotelPreference,interests:lead.interests};
}

export function redactContacts(text){
 return String(text||'').replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,'[email removed]')
  .replace(/\+?\d[\d ()-]{7,}\d/g,'[number removed]');
}

export async function generateDraft(env,{instructions,context,instruction,structured}){
 const settings=aiSettings(env),maxTokens=structured?6500:1000;
 const input=JSON.stringify({request:settings.provider==='gemini'?redactContacts(instruction):instruction,records:context});
 let response;
 if(settings.provider==='gemini'){
  // Fixed Google endpoint; the secret is a header, never a URL or client asset.
  response=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(settings.model)+':generateContent',{
   method:'POST',headers:{'x-goog-api-key':settings.key,'Content-Type':'application/json'},
   body:JSON.stringify({systemInstruction:{parts:[{text:instructions}]},contents:[{role:'user',parts:[{text:input}]}],
    generationConfig:{maxOutputTokens:maxTokens,...(structured?{responseFormat:{text:{mimeType:'APPLICATION_JSON',schema:itinerarySchema}}}:{})}}),
   signal:AbortSignal.timeout(45000)});
 }else{
  response=await fetch('https://api.openai.com/v1/responses',{method:'POST',headers:{Authorization:'Bearer '+settings.key,'Content-Type':'application/json'},
   body:JSON.stringify({model:settings.model,store:false,max_output_tokens:maxTokens,...(structured?{text:{format:{type:'json_schema',name:'travel_itinerary',strict:true,schema:itinerarySchema}}}:{}),instructions,input}),signal:AbortSignal.timeout(45000)});
 }
 if(response.status===429)return {error:'Your AI allowance or request limit has been reached. Try later; you can still edit and save itineraries manually.',status:429};
 if(!response.ok)return {error:'The AI service could not prepare this draft. Check its connection and try again later.',status:502};
 const result=await response.json();
 if(settings.provider==='gemini'){
  const candidate=result.candidates?.[0];
  if(candidate?.finishReason&&candidate.finishReason!=='STOP')return {error:'The AI draft was incomplete or blocked. Try a shorter plan or a different instruction.',status:502};
  return {text:(candidate?.content?.parts||[]).filter(p=>!p.thought&&typeof p.text==='string').map(p=>p.text).join('\n')};
 }
 return {text:(result.output||[]).flatMap(x=>x.content||[]).filter(x=>x.type==='output_text').map(x=>x.text).join('\n')};
}
