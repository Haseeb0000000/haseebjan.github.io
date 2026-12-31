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
export const shareableQuote=r=>['Sent','Accepted'].includes(r.status);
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
 itinerary:itinerary?{...keys(itinerary,['title','summary','inclusions','exclusions']),days:itinerary.days.map(d=>keys(d,['title','place','description','stay','meals','transport']))}:null,
 quotes:quotes.map(q=>({...keys(q,['title','packageTier','status','validUntil','hotelOption','roomOption','mealOption','transportOption','extrasOption']),total:quoteTotals(q).total})),
 booking:booking?keys(booking,['status','start','end']):null,payments:null,
 vouchers:vouchers.map(r=>voucherSnapshot(r,booking,lead))};
 if(payments){const summary=paymentSummary(payments,booking);result.payments={total:Number(booking.total),received:summary.netReceived,balance:summary.balance};if(Object.values(result.payments).some(n=>!Number.isFinite(n)||n<0))throw Error('Check payment totals before sharing.');}
 if(new TextEncoder().encode(JSON.stringify(result)).length>500000)throw Error('The selected travel details are too large to share.');
 return result;
}
export async function customerPortalAdmin(request,env,identity,{body,findRecord,readRows,fail,json}){
 const match=new URL(request.url).pathname.match(/^\/api\/customer-portal\/([^/]+)\/(status|preview|create|revoke)$/);
 if(!match||!uuid.test(match[1])||request.method!=='POST')fail(404,'Not found.');
 if(identity.role!=='owner'||identity.active===false)fail(403,'Only the owner can manage customer links.');
 if(!env.WEBSITE_INBOX)fail(503,'Customer portal is unavailable.');
 const [,id,action]=match,team=identity.team_id;
 // Revocation remains possible even if the lead has been archived.
 const current=await query(env,'SELECT token_hash,created_at,expires_at FROM customer_portals WHERE team_id=? AND lead_id=?',team,id).first();
 const now=Date.now(),active=Boolean(current?.token_hash&&current.expires_at>now);
 if(action==='revoke'){
  await query(env,"UPDATE customer_portals SET token_hash=NULL,snapshot_json='' WHERE team_id=? AND lead_id=?",team,id).run();return json({ok:true});
 }
 const lead=await findRecord(env,'enquiries',id,identity);
 if(action==='create'&&isTrainingRecord(lead))fail(400,'Training enquiries cannot create customer portal links.');
 if(action==='status')return json({state:active?'active':current?.token_hash?'expired':current?'revoked':'none',expiresAt:current?.expires_at??null});
 const input=await body(request),quoteIds=input.quoteIds??[],voucherIds=input.voucherIds??[];
 if(!Array.isArray(voucherIds)||voucherIds.length>20||new Set(voucherIds).size!==voucherIds.length||voucherIds.some(x=>typeof x!=='string'||!uuid.test(x))||!Array.isArray(quoteIds)||quoteIds.length>3||new Set(quoteIds).size!==quoteIds.length||quoteIds.some(x=>typeof x!=='string'||!uuid.test(x))||[input.itineraryId,input.bookingId].some(x=>x&&!uuid.test(x))||typeof input.includePayments!=='boolean'||![7,14,30].includes(input.days))fail(400,'Check the selected records and expiry.');
 const [itinerary,quotes,booking]=await Promise.all([input.itineraryId?findRecord(env,'documents',input.itineraryId,identity):null,Promise.all(quoteIds.map(q=>findRecord(env,'quotes',q,identity))),input.bookingId?findRecord(env,'bookings',input.bookingId,identity):null]);
 if((input.includePayments||voucherIds.length)&&(!booking||booking.enquiryId!==id||!shareableBooking(booking)))fail(400,'Select a confirmed booking for this lead first.');
 const vouchers=await Promise.all(voucherIds.map(v=>findRecord(env,'operations',v,identity)));
 const payments=input.includePayments?(await readRows(env,'payments',identity,'archived=eq.false&select=id,data,created_at,updated_at&data->>bookingId=eq.'+booking.id)).map(r=>({...r.data,id:r.id})):null;
 let snapshot;try{snapshot=portalSnapshot(lead,itinerary,quotes,booking,payments,vouchers)}catch(e){fail(400,e.message);}
 const payload=JSON.stringify(snapshot),fingerprint=await hashToken(JSON.stringify([snapshot,input.days,current?.token_hash??null,current?.created_at??null,current?.expires_at??null]));
 if(action==='preview')return json({snapshot,fingerprint,active});
 if(input.fingerprint!==fingerprint)fail(409,'Travel details or link status changed. Preview again.');
 if(active&&input.replace!==true)fail(409,'Revoke or explicitly replace the active link.');
 const token=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join(''),hash=await hashToken(token),expiry=now+input.days*86400000;
 const result=await query(env,'INSERT INTO customer_portals(team_id,lead_id,token_hash,snapshot_json,created_at,expires_at) VALUES(?,?,?,?,?,?) ON CONFLICT(team_id,lead_id) DO UPDATE SET token_hash=excluded.token_hash,snapshot_json=excluded.snapshot_json,created_at=excluded.created_at,expires_at=excluded.expires_at WHERE customer_portals.token_hash IS ? AND customer_portals.created_at IS ?',team,id,hash,payload,now,expiry,current?.token_hash??null,current?.created_at??null).run();
 if(result.meta?.changes!==1)fail(409,'Link status changed. Preview again.');
 return json({url:new URL('/portal.html#'+token,request.url).href,expiresAt:expiry});
}
export async function customerPortalPublic(request,env,{json}){
 if(request.method!=='POST'||request.headers.get('origin')!==new URL(request.url).origin)return json({error:'Request not permitted.'},403);
 if(!env.WEBSITE_INBOX||!env.AUTH_RATE_LIMITER)return json({error:'Travel portal temporarily unavailable.'},503);
 const token=request.headers.get('x-portal-token');
 if(!tokenPattern.test(token||''))return json({error:'This travel link is invalid or expired.'},404);
 if(!(await env.AUTH_RATE_LIMITER.limit({key:'portal:'+ (request.headers.get('cf-connecting-ip')||'unknown')})).success)return json({error:'Please wait before trying again.'},429);
 const row=await query(env,'SELECT snapshot_json,created_at,expires_at FROM customer_portals WHERE token_hash=? AND expires_at>?',await hashToken(token),Date.now()).first();
 if(!row||row.expires_at<=Date.now())return json({error:'This travel link is invalid or expired. Contact The Holiday Host for a new link.'},410);
 return json({snapshot:JSON.parse(row.snapshot_json),sharedAt:row.created_at,expiresAt:row.expires_at});
}
