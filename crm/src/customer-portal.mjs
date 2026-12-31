import {canAccess} from '../public/access.mjs';
import {isTrainingRecord} from '../public/workspace-scope.mjs';
import {voucherSnapshot} from '../public/operations-domain.mjs';
import {hashToken} from './customer-upload.mjs';
import {quoteTotals} from '../public/domain.mjs';
import {paymentSummary} from '../public/features-domain.mjs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const tokenPattern=/^[0-9a-f]{64}$/;
const str=v=>typeof v==='string'?v:'';
const keys=(r,fields)=>Object.fromEntries(fields.map(k=>[k,str(r[k])]));
const query=(env,sql,...args)=>env.WEBSITE_INBOX.prepare(sql).bind(...args);
export const shareableItinerary=r=>r.recordType==='travel-itinerary'&&r.reviewStatus==='Ready to share';
const localDate=()=>new Date(Date.now()+19800000).toISOString().slice(0,10);
export const shareableQuote=r=>['Sent','Accepted'].includes(r.status);
export const acceptableQuote=(r,date=localDate())=>r.status==='Sent'&&!!r.reference&&(!r.validUntil||r.validUntil>=date);
export const staffPortalAccess=m=>m.role==='staff'&&!!m.permissions&&m.active!==false&&canAccess(m,'enquiries',true)&&(canAccess(m,'itineraries',true)||canAccess(m,'quotes',true));
export const shareableBooking=r=>['Confirmed','Travelling','Completed'].includes(r.status);
export function portalSnapshot(lead,itinerary,quotes,booking,payments=null,vouchers=[]){
 const related=r=>r.enquiryId===lead.id;
 if(itinerary&&(!related(itinerary)||!shareableItinerary(itinerary)))throw Error('Select a ready-to-share itinerary for this lead.');
 if(quotes.length>3||quotes.some(q=>!related(q)||!shareableQuote(q)))throw Error('Select up to three sent or accepted quotations for this lead.');
 if(booking&&(!related(booking)||!shareableBooking(booking)))throw Error('Select a confirmed booking for this lead.');
 if(!itinerary&&!quotes.length&&!booking)throw Error('Select at least one item to share.');
 if(payments&&!booking)throw Error('Select a booking to share its payment totals.');
 if(!Array.isArray(vouchers)||vouchers.length>20||new Set(vouchers.map(r=>r.id)).size!==vouchers.length)throw Error('Choose up to 20 different service vouchers.');
 if(vouchers.length&&!booking)throw Error('Select the confirmed booking before sharing vouchers.');
 const result={trip:keys(lead,['destination','start','trip']),travellers:Number(lead.travellers)||0,
 itinerary:itinerary?{...keys(itinerary,['title','summary','inclusions','exclusions','policies','customerNotes']),days:itinerary.days.map(d=>keys(d,['title','place','description','stay','meals','transport','hotelCategory','activities']))}:null,
 quotes:quotes.map(q=>({...keys(q,['title','packageTier','status','validUntil','hotelOption','roomOption','mealOption','transportOption','extrasOption']),total:quoteTotals(q).total,reference:str(q.id).slice(-8).toUpperCase(),revision:Number(q.revision)||1})),
 booking:booking?keys(booking,['status','start','end']):null,payments:null,
 vouchers:vouchers.map(r=>voucherSnapshot(r,booking,lead))};
 if(payments){const summary=paymentSummary(payments,booking);result.payments={total:Number(booking.total),received:summary.netReceived,balance:summary.balance};if(Object.values(result.payments).some(n=>!Number.isFinite(n)||n<0))throw Error('Check payment totals before sharing.');}
 if(new TextEncoder().encode(JSON.stringify(result)).length>500000)throw Error('The selected travel details are too large to share.');
 return result;
}
export async function customerPortalAdmin(request,env,identity,{body,findRecord,readRows,fail,json}){
 const match=new URL(request.url).pathname.match(/^\/api\/customer-portal\/([^/]+)\/(status|preview|create|revoke|grant)$/);
 if(!match||!uuid.test(match[1])||request.method!=='POST')fail(404,'Not found.');
 const owner=identity.role==='owner'&&identity.active!==false;
 if(!owner&&!staffPortalAccess(identity))fail(403,'Customer sharing access is required.');
 if(!env.WEBSITE_INBOX)fail(503,'Customer portal is unavailable.');
 const [,id,action]=match,team=identity.team_id;
 const grant=await query(env,'SELECT enabled FROM customer_portal_grants WHERE team_id=? AND lead_id=?',team,id).first();
 if(!owner&&!grant?.enabled)fail(403,'The owner has not enabled staff sharing for this customer.');
 if(action==='grant'){if(!owner)fail(403,'Only the owner can approve staff sharing.');const lead=await findRecord(env,'enquiries',id,identity);if(isTrainingRecord(lead))fail(400,'Training enquiries cannot enable sharing.');const input=await body(request);if(typeof input.enabled!=='boolean')fail(400,'Choose whether staff sharing is enabled.');await query(env,'INSERT INTO customer_portal_grants(team_id,lead_id,enabled) VALUES(?,?,?) ON CONFLICT(team_id,lead_id) DO UPDATE SET enabled=excluded.enabled',team,id,input.enabled?1:0).run();return json({ok:true});}
 // Revocation remains possible even if the lead has been archived.
 const current=await query(env,'SELECT token_hash,created_at,expires_at,snapshot_json FROM customer_portals WHERE team_id=? AND lead_id=?',team,id).first();
 const now=Date.now(),active=Boolean(current?.token_hash&&current.expires_at>now);
 const staffOwned=!!(current?.snapshot_json&&JSON.parse(current.snapshot_json).staffShared===true);
 if(action==='revoke'){
  if(!owner&&!staffOwned)fail(403,'Only the owner can revoke this link.');
  const revoked=await query(env,"UPDATE customer_portals SET token_hash=NULL,snapshot_json='' WHERE team_id=? AND lead_id=? AND token_hash IS ? AND created_at IS ? AND (?=1 OR EXISTS(SELECT 1 FROM customer_portal_grants WHERE team_id=? AND lead_id=? AND enabled=1))",team,id,current?.token_hash??null,current?.created_at??null,owner?1:0,team,id).run();if(current&&revoked.meta?.changes!==1)fail(409,'Link or permission changed. Refresh before revoking.');return json({ok:true});
 }
 const lead=await findRecord(env,'enquiries',id,identity);
 if(isTrainingRecord(lead)&&(!owner||action==='create'))fail(400,'Training enquiries cannot create customer portal links.');
 if(action==='status'){const responses=await query(env,'SELECT quote_json,accepted_at FROM customer_quote_responses WHERE team_id=? AND lead_id=? ORDER BY accepted_at DESC LIMIT 20',team,id).all();return json({state:active?'active':current?.token_hash?'expired':current?'revoked':'none',expiresAt:current?.expires_at??null,staffEnabled:!!grant?.enabled,canReplace:owner||staffOwned,responses:(canAccess(identity,'quotes')?responses.results||[]:[]).map(r=>({quote:JSON.parse(r.quote_json),acceptedAt:r.accepted_at}))});}
 const input=await body(request),quoteIds=input.quoteIds??[],voucherIds=input.voucherIds??[];
 if(!Array.isArray(voucherIds)||voucherIds.length>20||new Set(voucherIds).size!==voucherIds.length||voucherIds.some(x=>typeof x!=='string'||!uuid.test(x))||!Array.isArray(quoteIds)||quoteIds.length>3||new Set(quoteIds).size!==quoteIds.length||quoteIds.some(x=>typeof x!=='string'||!uuid.test(x))||[input.itineraryId,input.bookingId].some(x=>x&&!uuid.test(x))||typeof input.includePayments!=='boolean'||![7,14,30].includes(input.days))fail(400,'Check the selected records and expiry.');
 if(!owner&&(input.bookingId||input.includePayments||voucherIds.length||input.itineraryId&&!canAccess(identity,'itineraries',true)||quoteIds.length&&!canAccess(identity,'quotes',true)))fail(403,'Staff can share only approved itineraries and quotations with edit access.');
 if(!owner&&active&&!staffOwned)fail(403,'An owner-managed link is active. Ask the owner to revoke it.');
 const [itinerary,quotes,booking]=await Promise.all([input.itineraryId?findRecord(env,'documents',input.itineraryId,identity):null,Promise.all(quoteIds.map(q=>findRecord(env,'quotes',q,identity))),input.bookingId?findRecord(env,'bookings',input.bookingId,identity):null]);
 if((input.includePayments||voucherIds.length)&&(!booking||booking.enquiryId!==id||!shareableBooking(booking)))fail(400,'Select a confirmed booking for this lead first.');
 const vouchers=await Promise.all(voucherIds.map(v=>findRecord(env,'operations',v,identity)));
 const payments=input.includePayments?(await readRows(env,'payments',identity,'archived=eq.false&select=id,data,created_at,updated_at&data->>bookingId=eq.'+booking.id)).map(r=>({...r.data,id:r.id})):null;
 let snapshot;try{snapshot=portalSnapshot(lead,itinerary,quotes,booking,payments,vouchers)}catch(e){fail(400,e.message);}
 if(!owner)snapshot.staffShared=true;
 const payload=JSON.stringify(snapshot),fingerprint=await hashToken(JSON.stringify([snapshot,input.days,current?.token_hash??null,current?.created_at??null,current?.expires_at??null]));
 if(action==='preview')return json({snapshot,fingerprint,active});
 if(input.fingerprint!==fingerprint)fail(409,'Travel details or link status changed. Preview again.');
 if(active&&input.replace!==true)fail(409,'Revoke or explicitly replace the active link.');
 const token=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join(''),hash=await hashToken(token),expiry=now+input.days*86400000;
 const result=await query(env,'INSERT INTO customer_portals(team_id,lead_id,token_hash,snapshot_json,created_at,expires_at) SELECT ?,?,?,?,?,? WHERE ?=1 OR EXISTS(SELECT 1 FROM customer_portal_grants WHERE team_id=? AND lead_id=? AND enabled=1) ON CONFLICT(team_id,lead_id) DO UPDATE SET token_hash=excluded.token_hash,snapshot_json=excluded.snapshot_json,created_at=excluded.created_at,expires_at=excluded.expires_at WHERE customer_portals.token_hash IS ? AND customer_portals.created_at IS ?',team,id,hash,payload,now,expiry,owner?1:0,team,id,current?.token_hash??null,current?.created_at??null).run();
 if(result.meta?.changes!==1)fail(409,'Link status changed. Preview again.');
 return json({url:new URL('/portal.html#'+token,request.url).href,expiresAt:expiry});
}
export async function customerPortalPublic(request,env,{json}){
 if(request.method!=='POST'||request.headers.get('origin')!==new URL(request.url).origin)return json({error:'Request not permitted.'},403);
 if(!env.WEBSITE_INBOX||!env.AUTH_RATE_LIMITER)return json({error:'Travel portal temporarily unavailable.'},503);
 const token=request.headers.get('x-portal-token');
 if(!tokenPattern.test(token||''))return json({error:'This travel link is invalid or expired.'},404);
 if(!(await env.AUTH_RATE_LIMITER.limit({key:'portal:'+ (request.headers.get('cf-connecting-ip')||'unknown')})).success)return json({error:'Please wait before trying again.'},429);
 const row=await query(env,'SELECT team_id,lead_id,token_hash,snapshot_json,created_at,expires_at FROM customer_portals WHERE token_hash=? AND expires_at>?',await hashToken(token),Date.now()).first();
 if(!row||row.expires_at<=Date.now())return json({error:'This travel link is invalid or expired. Contact The Holiday Host for a new link.'},410);
 const snapshot=JSON.parse(row.snapshot_json);delete snapshot.staffShared;
 const prior=await query(env,'SELECT choice,accepted_at FROM customer_quote_responses WHERE token_hash=?',row.token_hash).first();
 const accepting=new URL(request.url).pathname.endsWith('/accept');
 if(accepting){
  let input;try{const raw=await request.text();if(raw.length>500)return json({error:'Invalid response.'},400);input=JSON.parse(raw);}catch{return json({error:'Invalid response.'},400);}
  const choice=input?.choice,quote=snapshot.quotes?.[choice];
  if(!Number.isInteger(choice)||!quote||!acceptableQuote(quote)||input.confirmed!==true)return json({error:'Choose a current quotation and confirm your selection.'},400);
  if(prior)return json({error:'A response has already been recorded for this link.'},409);
  const result=await query(env,'INSERT OR IGNORE INTO customer_quote_responses(token_hash,team_id,lead_id,choice,quote_json,accepted_at) SELECT token_hash,team_id,lead_id,?,?,? FROM customer_portals WHERE token_hash=? AND expires_at>? AND snapshot_json=?',choice,JSON.stringify(quote),Date.now(),row.token_hash,Date.now(),row.snapshot_json).run();
  if(result.meta?.changes!==1)return json({error:'This link changed or a response was already recorded.'},409);
  return json({ok:true});
 }
 return json({snapshot,accepted:prior?{choice:prior.choice,acceptedAt:prior.accepted_at}:null,acceptOptions:snapshot.quotes.map((q,i)=>acceptableQuote(q)?i:-1).filter(i=>i>=0),sharedAt:row.created_at,expiresAt:row.expires_at});
}
