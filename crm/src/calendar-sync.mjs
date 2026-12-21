// Dedicated app-created calendar only; no customer names, email, phone, quotes or locations.
import {validToken,localDay} from './reminders.mjs';
const scope='https://www.googleapis.com/auth/calendar.app.created', account='holidayhost07@gmail.com';
const callback='https://holiday-host-crm.holidayhost07.workers.dev/api/calendar/callback';
const encoder=new TextEncoder(),decoder=new TextDecoder();
const hex=bytes=>[...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,'0')).join('');
const b64=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const unb64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-s.length%4)%4)),x=>x.charCodeAt(0));
const hash=async s=>hex(await crypto.subtle.digest('SHA-256',encoder.encode(s)));
const rand=()=>b64(crypto.getRandomValues(new Uint8Array(32)));
export const calendarConfigured=env=>Boolean(env.GOOGLE_CALENDAR_CLIENT_ID&&env.GOOGLE_CALENDAR_CLIENT_SECRET&&env.CALENDAR_TOKEN_KEY&&env.WEBSITE_INBOX);
const query=(env,sql,...params)=>env.WEBSITE_INBOX.prepare(sql).bind(...params);
async function key(secret){return crypto.subtle.importKey('raw',await crypto.subtle.digest('SHA-256',encoder.encode(secret)),{name:'AES-GCM'},false,['encrypt','decrypt']);}
export async function encryptToken(token,secret){const iv=crypto.getRandomValues(new Uint8Array(12));return b64(iv)+'.'+b64(await crypto.subtle.encrypt({name:'AES-GCM',iv},await key(secret),encoder.encode(token)));}
export async function decryptToken(value,secret){const [iv,cipher]=value.split('.');return decoder.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(iv)},await key(secret),unb64(cipher)));}
async function tokenRequest(env,params){
 const r=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:env.GOOGLE_CALENDAR_CLIENT_ID,client_secret:env.GOOGLE_CALENDAR_CLIENT_SECRET,...params}),signal:AbortSignal.timeout(10000)});
 if(!r.ok)throw Error('Google authorization failed.');return r.json();
}
async function google(token,path,options={}){
 const r=await fetch('https://www.googleapis.com/calendar/v3'+path,{...options,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',...options.headers},signal:AbortSignal.timeout(10000)});
 if(!r.ok)throw Error('Google Calendar returned '+r.status);return r.status===204?null:r.json();
}
const eventTitles={arrival:'Trip arrival',followup:'Customer follow-up',arrangement:'Trip arrangement',document:'Document expiry',payment:'Balance payment review'};
export function validSnapshot(input){
 return typeof input?.timestamp==='number'&&Number.isSafeInteger(input.timestamp)&&Math.abs(Date.now()/1000-input.timestamp)<600&&Array.isArray(input.events)&&input.events.length<=250&&input.events.every(e=>e&&Object.hasOwn(eventTitles,e.type)&&/^[0-9a-f-]{36}$/i.test(e.id)&&/^\d{4}-\d{2}-\d{2}$/.test(e.date)&&!isNaN(Date.parse(e.date))&&new Date(e.date).toISOString().slice(0,10)===e.date)&&new Set(input.events.map(e=>e.type+e.id)).size===input.events.length;
}
export async function calendarSignature(input,secret){
 const text='calendar|'+input.timestamp+'|'+input.events.map(e=>e.type+','+e.id+','+e.date).join(';');
 const k=await crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);return hex(await crypto.subtle.sign('HMAC',k,encoder.encode(text)));
}
export async function calendarAdmin(request,env,identity,{json,fail}){
 if(identity.role!=='owner'||identity.team_id!==env.WEBSITE_TEAM_ID)fail(403,'Only the owner can connect the business calendar.');
 if(request.method!=='POST')fail(405,'Method not allowed.');
 const action=new URL(request.url).pathname.split('/').pop(),team=identity.team_id;
 const feedReady=Boolean(env.CALENDAR_TOKEN_KEY&&env.WEBSITE_INBOX);
 if(action==='feed-create'){
  if(!feedReady)fail(503,'Private calendar feed is not configured.');
  if(!(await env.AUTH_RATE_LIMITER.limit({key:'calendar-feed:'+team})).success)fail(429,'Please wait before trying again.');
  const token=rand();
  await query(env,"INSERT INTO calendar_feeds(team_id,token_hash,created_at) VALUES(?,?,?) ON CONFLICT(team_id) DO UPDATE SET token_hash=excluded.token_hash,created_at=excluded.created_at",team,await hash(token),Date.now()).run();
  return json({url:new URL('/calendar-feed/'+token+'.ics',request.url).href});
 }
 if(action==='feed-revoke'){
  if(!feedReady)fail(503,'Feed is not configured.');
  await query(env,'DELETE FROM calendar_feeds WHERE team_id=?',team).run();return json({ok:true});
 }
 const feed=feedReady?await query(env,'SELECT created_at,snapshot_at FROM calendar_feeds WHERE team_id=?',team).first():null;
 const feedStatus={feedReady,feedActive:!!feed,feedUpdated:feed?.snapshot_at||null};
 if(!calendarConfigured(env))return json({configured:false,connected:false,...feedStatus});
 const current=await query(env,'SELECT calendar_id,connected_at,last_sync_at,last_status,conflict_count FROM calendar_connections WHERE team_id=?',team).first();
 if(action==='status')return json({configured:true,...feedStatus,connected:!!current?.connected_at,lastSync:current?.last_sync_at||null,status:current?.last_status||'not-connected',conflicts:current?.conflict_count||0});
 if(action==='disconnect'){await query(env,"UPDATE calendar_connections SET encrypted_token='',connected_at=0,last_status='disconnected' WHERE team_id=?",team).run();return json({ok:true});}
 if(action!=='connect')fail(404,'Unknown calendar action.');
 if(!(await env.AUTH_RATE_LIMITER.limit({key:'calendar:'+team})).success)fail(429,'Please wait before trying again.');
 const state=rand(),verifier=rand(),challenge=b64(await crypto.subtle.digest('SHA-256',encoder.encode(verifier)));
 await query(env,'DELETE FROM calendar_oauth_states WHERE expires_at<? OR team_id=?',Date.now(),team).run();
 await query(env,'INSERT INTO calendar_oauth_states(state_hash,team_id,verifier,expires_at) VALUES(?,?,?,?)',await hash(state),team,verifier,Date.now()+600000).run();
 const target=new URL('https://accounts.google.com/o/oauth2/v2/auth');target.search=new URLSearchParams({client_id:env.GOOGLE_CALENDAR_CLIENT_ID,redirect_uri:callback,response_type:'code',scope:'openid email '+scope,access_type:'offline',prompt:'consent',login_hint:account,state,code_challenge:challenge,code_challenge_method:'S256'}).toString();
 return json({url:target.href});
}
export async function calendarCallback(request,env,{json}){
 const url=new URL(request.url),state=url.searchParams.get('state'),code=url.searchParams.get('code');
 const done=status=>new Response(null,{status:303,headers:{Location:'/?calendar='+status,'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
 if(!calendarConfigured(env)||request.method!=='GET'||!state||!code||!/^[A-Za-z0-9_-]{43}$/.test(state)||code.length>2048)return done('not-connected');
 const h=await hash(state),row=await query(env,'SELECT team_id,verifier,expires_at FROM calendar_oauth_states WHERE state_hash=?',h).first();
 if(!row||row.expires_at<Date.now()||row.team_id!==env.WEBSITE_TEAM_ID)return done('expired');
 const claim=await query(env,'DELETE FROM calendar_oauth_states WHERE state_hash=? AND expires_at>=?',h,Date.now()).run();if(claim.meta?.changes!==1)return done('expired');
 try{
  const t=await tokenRequest(env,{grant_type:'authorization_code',code,redirect_uri:callback,code_verifier:row.verifier});
  if(!t.refresh_token||!t.access_token||!String(t.scope||'').split(' ').includes(scope))return done('not-connected');
  const info=await fetch('https://openidconnect.googleapis.com/v1/userinfo',{headers:{Authorization:'Bearer '+t.access_token},signal:AbortSignal.timeout(10000)}).then(r=>r.json());
  if(info.email!==account||info.email_verified!==true)return done('wrong-account');
  const old=await query(env,'SELECT calendar_id FROM calendar_connections WHERE team_id=?',row.team_id).first();
  const calendarId=old?.calendar_id||(await google(t.access_token,'/calendars',{method:'POST',body:JSON.stringify({summary:'The Holiday Host CRM',description:'Generic operational dates only. CRM remains the business system of record.',timeZone:'Asia/Kolkata'})})).id;
  if(typeof calendarId!=='string'||!calendarId)throw Error('Missing calendar');
  await query(env,"INSERT INTO calendar_connections(team_id,calendar_id,encrypted_token,connected_at,last_status) VALUES(?,?,?,?,'connected') ON CONFLICT(team_id) DO UPDATE SET calendar_id=excluded.calendar_id,encrypted_token=excluded.encrypted_token,connected_at=excluded.connected_at,last_status='connected'",row.team_id,calendarId,await encryptToken(t.refresh_token,env.CALENDAR_TOKEN_KEY),Date.now()).run();
  return done('connected');
 }catch{return done('not-connected');}
}
const plusDay=date=>new Date(Date.parse(date)+86400000).toISOString().slice(0,10);
export function calendarEventPayload(event,source){
 return {summary:eventTitles[event.type],start:{date:event.date},end:{date:plusDay(event.date)},visibility:'private',transparency:'transparent',extendedProperties:{private:{hh_source:'crm',hh_id:source,hh_date:event.date}}};
}
export async function calendarSyncRoute(request,env,{body,json}){
 if(request.method!=='POST'||!env.REMINDER_HOOK_SECRET)return json({error:'Not authorised.'},403);
 let input;try{input=await body(request);}catch{return json({error:'Invalid snapshot.'},400);}
 if(!validSnapshot(input)||!await validToken(request.headers.get('x-holiday-host-calendar-signature'),await calendarSignature(input,env.REMINDER_HOOK_SECRET)))return json({error:'Not authorised.'},403);
 let feedUpdated=false;
 if(env.CALENDAR_TOKEN_KEY&&env.WEBSITE_INBOX){
  const feed=await query(env,'SELECT team_id FROM calendar_feeds WHERE team_id=?',env.WEBSITE_TEAM_ID).first();
  if(feed){
   const events=await Promise.all(input.events.map(async event=>({uid:await hash(env.CALENDAR_TOKEN_KEY+'|feed|'+event.type+'|'+event.id),type:event.type,date:event.date})));
   const result=await query(env,'UPDATE calendar_feeds SET snapshot=?,snapshot_at=? WHERE team_id=? AND (snapshot_at IS NULL OR snapshot_at<=?)',JSON.stringify(events),input.timestamp*1000,env.WEBSITE_TEAM_ID,input.timestamp*1000).run();
   feedUpdated=result.meta?.changes===1;
  }
 }
 if(!calendarConfigured(env))return json({ok:true,feedUpdated,skipped:'oauth-not-configured'});
 const team=env.WEBSITE_TEAM_ID,connection=await query(env,'SELECT * FROM calendar_connections WHERE team_id=? AND connected_at>0',team).first();if(!connection)return json({ok:true,feedUpdated,skipped:'not-connected'});
 const lease=await query(env,'UPDATE calendar_connections SET lease_until=? WHERE team_id=? AND lease_until<? AND connected_at>0',Date.now()+180000,team,Date.now()).run();if(lease.meta?.changes!==1)return json({ok:true,skipped:'busy'});
 let conflicts=0,changes=0;
 try{
  const t=await tokenRequest(env,{grant_type:'refresh_token',refresh_token:await decryptToken(connection.encrypted_token,env.CALENDAR_TOKEN_KEY)});
  const base='/calendars/'+encodeURIComponent(connection.calendar_id)+'/events';
  const r=await google(t.access_token,base+'?maxResults=2500&privateExtendedProperty=hh_source%3Dcrm&showDeleted=false');if(r.nextPageToken)throw Error('Calendar exceeds safe sync limit.');
  const existing=new Map((r.items||[]).filter(e=>e.extendedProperties?.private?.hh_id).map(e=>[e.extendedProperties.private.hh_id,e]));
  for(const event of input.events){
   const source=await hash(env.CALENDAR_TOKEN_KEY+'|'+event.type+'|'+event.id),current=existing.get(source);existing.delete(source);
   const desired=calendarEventPayload(event,source);
   if(current&&current.start?.date!==current.extendedProperties.private.hh_date){conflicts++;continue;}
   if(current&&current.start?.date===event.date&&current.summary===desired.summary)continue;
   if(changes>=15)continue;
   if(current)await google(t.access_token,base+'/'+encodeURIComponent(current.id),{method:'PATCH',body:JSON.stringify(desired)});
   else await google(t.access_token,base,{method:'POST',body:JSON.stringify({id:source,...desired})});
   changes++;
  }
  // Remove only CRM-created, unchanged, future events; preserve manually altered dates and past history.
  for(const current of existing.values()){
   if(current.start?.date!==current.extendedProperties.private.hh_date){conflicts++;continue;}
   if(changes>=15||!current.start?.date||current.start.date<localDay(new Date()))continue;
   await google(t.access_token,base+'/'+encodeURIComponent(current.id),{method:'DELETE'});changes++;
  }
  await query(env,"UPDATE calendar_connections SET last_sync_at=?,last_status=?,conflict_count=?,lease_until=0 WHERE team_id=?",Date.now(),changes>=15?'more-pending':'synced',conflicts,team).run();
  return json({ok:true,changes,conflicts});
 }catch{
  await query(env,"UPDATE calendar_connections SET last_status='needs-attention',lease_until=0 WHERE team_id=?",team).run();return json({error:'Google Calendar sync could not complete.'},502);
 }
}

// Read-only calendar subscription. The URL is a bearer credential; only a hashed token is stored.
// Events contain generic operational type, opaque stable UID, and date, never names or business IDs.
export function renderCalendarFeed(events,timestamp){
 const stamp=new Date(timestamp).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//The Holiday Host//CRM Calendar//EN','CALSCALE:GREGORIAN','X-WR-CALNAME:The Holiday Host CRM','X-WR-TIMEZONE:Asia/Kolkata'];
 for(const event of events){
  if(!Object.hasOwn(eventTitles,event.type)||!/^[a-f0-9]{64}$/.test(event.uid)||!/^\d{4}-\d{2}-\d{2}$/.test(event.date)||isNaN(Date.parse(event.date))||new Date(event.date).toISOString().slice(0,10)!==event.date)throw Error('Invalid stored calendar event');
  lines.push('BEGIN:VEVENT','UID:'+event.uid+'@theholidayhost.in','DTSTAMP:'+stamp,'DTSTART;VALUE=DATE:'+event.date.replace(/-/g,''),'DTEND;VALUE=DATE:'+plusDay(event.date).replace(/-/g,''),'SUMMARY:'+eventTitles[event.type],'CLASS:PRIVATE','TRANSP:TRANSPARENT','END:VEVENT');
 }
 return lines.concat('END:VCALENDAR','').join('\r\n');
}
export async function privateCalendarFeed(request,env){
 const headers={'Cache-Control':'no-store','Content-Type':'text/calendar; charset=utf-8','X-Robots-Tag':'noindex, nofollow, noarchive','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'};
 const path=new URL(request.url).pathname,match=path.match(/^\/calendar-feed\/([A-Za-z0-9_-]{43})\.ics$/);
 if(!match||!['GET','HEAD'].includes(request.method)||!env.WEBSITE_INBOX||!env.CALENDAR_TOKEN_KEY)return new Response('Not found',{status:404,headers});
 const row=await query(env,'SELECT snapshot,snapshot_at FROM calendar_feeds WHERE token_hash=?',await hash(match[1])).first();
 if(!row)return new Response('Not found',{status:404,headers});
 if(!row.snapshot||!row.snapshot_at||Date.now()-row.snapshot_at>86400000)return new Response('Calendar update pending',{status:503,headers:{...headers,'Retry-After':'1800'}});
 try{return new Response(request.method==='HEAD'?null:renderCalendarFeed(JSON.parse(row.snapshot),row.snapshot_at),{headers});}catch{return new Response('Calendar update pending',{status:503,headers});}
}
