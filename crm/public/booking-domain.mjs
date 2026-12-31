import {checklistKey,hotelKinds,transportKinds} from './operations-domain.mjs';
export const servicePlans=[['both','Accommodation and transport'],['hotel','Accommodation only'],['transport','Transport only'],['other','Other supplier services only']];
const active=['Confirmed','Travelling','Completed'];
const clean=x=>String(x??'').trim();
const validDate=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T12:00:00Z'))&&new Date(x+'T12:00:00Z').toISOString().slice(0,10)===x;
const cents=x=>Math.round(Number(x)*100);
export function bookingReference(b){return b?.id?'HH-'+String(b.id).replaceAll('-','').toUpperCase():'Assigned on save';}
export function tripDuration(start,end){if(!validDate(start)||!validDate(end)||end<start)return null;const nights=Math.round((Date.parse(end+'T12:00:00Z')-Date.parse(start+'T12:00:00Z'))/86400000);return {days:nights+1,nights};}
export function bookingDefaults(lead={},quote={}){const total=Number(lead.travellers)||0,children=Number(lead.childCount)||0;let end='';if(validDate(lead.start)&&Number.isInteger(Number(lead.durationDays))&&Number(lead.durationDays)>0){const d=new Date(lead.start+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+Number(lead.durationDays)-1);end=d.toISOString().slice(0,10);}return {start:lead.start||'',end,adultCount:Math.max(0,total-children),childCount:children,assignee:lead.assignee||'',servicePlan:'both',quoteId:quote.id||''};}
export function supplierReadiness(b,operations=[]){const plan=b.servicePlan||'both',rows=operations.filter(r=>r.bookingId===b.id&&!checklistKey(r)),missing=[];
 const hotel=rows.some(r=>hotelKinds.includes(r.kind)),transport=rows.some(r=>transportKinds.includes(r.kind)),other=rows.some(r=>!hotelKinds.includes(r.kind)&&!transportKinds.includes(r.kind));
 if(['both','hotel'].includes(plan)&&!hotel)missing.push('Accommodation arrangement');
 if(['both','transport'].includes(plan)&&!transport)missing.push('Transport arrangement');
 if(plan==='other'&&!other)missing.push('Supplier service arrangement');
 const unconfirmed=rows.filter(r=>!['Confirmed','Completed'].includes(r.status)||!clean(r.confirmation));
 const issues=operations.filter(r=>r.bookingId===b.id&&r.status==='Issue');
 return {ready:missing.length===0&&rows.length>0&&!unconfirmed.length&&!issues.length,missing,unconfirmed:unconfirmed.length,issues:issues.length,total:rows.length,confirmed:rows.length-unconfirmed.length};
}
export function validateBookingDetails(b){if(b.servicePlan!==undefined&&!servicePlans.some(([k])=>k===b.servicePlan))throw Error('Choose the required supplier services.');
 for(const key of ['adultCount','childCount'])if(b[key]!==undefined&&(!Number.isInteger(b[key])||b[key]<0||b[key]>100))throw Error('Enter valid adult and child counts.');
 if(b.adultCount!==undefined&&b.childCount!==undefined&&(b.adultCount+b.childCount<1||b.adultCount+b.childCount>100))throw Error('Enter between 1 and 100 travellers.');
 if(b.assignee!==undefined&&(typeof b.assignee!=='string'||b.assignee.length>100))throw Error('Check the assigned employee.');
 if(b.installments!==undefined){if(!Array.isArray(b.installments)||b.installments.length>20)throw Error('Enter up to 20 instalments.');
 let sum=0;for(const i of b.installments){if(!i||typeof i.label!=='string'||!i.label.trim()||i.label.length>80||!validDate(i.due)||typeof i.amount!=='number'||!Number.isFinite(i.amount)||i.amount<=0||Math.abs(i.amount*100-cents(i.amount))>0.00001)throw Error('Each instalment needs a label, due date and positive amount (up to two decimals).');sum+=cents(i.amount);}
 if(b.installments.length&&sum!==cents(b.total))throw Error('The instalment amounts must add up to the package total, including the advance.');}
 return b;
}
export function installmentBalances(b,netReceived=0){let credit=Math.max(0,cents(netReceived)||0);return (b.installments||[]).map((i,index)=>({...i,index})).sort((a,b)=>a.due.localeCompare(b.due)||a.index-b.index).map(i=>{const amount=cents(i.amount),allocated=Math.min(credit,amount);credit-=allocated;return {...i,allocated:allocated/100,balance:(amount-allocated)/100};});}
export function deriveSupplierState(b,previous,operations,canReview=true){if(!canReview){if(active.includes(b.status)&&b.status!==previous?.status)throw Error('Trip operations access is required to confirm supplier arrangements.');return !!previous?.suppliersConfirmed&&b.status===previous.status;}
 const state=supplierReadiness(b,operations);if(active.includes(b.status)&&!state.ready){if(previous?.status===b.status&&previous.suppliersConfirmed)return true;throw Error('Confirm actual supplier arrangements in Trip operations before confirming or starting this booking.');}return state.ready;}
export function confirmationSnapshot(b,lead,quote,operations){if(!b||!lead||!quote||quote.id!==b.quoteId||quote.status!=='Accepted'||!active.includes(b.status)||!supplierReadiness(b,operations).ready)throw Error('A confirmed booking with verified supplier arrangements and an accepted quotation is required.');
 return {reference:bookingReference(b),guest:lead.name,destination:lead.destination,package:quote.title,start:b.start,end:b.end,duration:tripDuration(b.start,b.end),adults:b.adultCount,children:b.childCount,travellers:lead.travellers,total:b.total,status:b.status,services:operations.filter(r=>r.bookingId===b.id&&!checklistKey(r)).map(r=>({kind:r.kind,name:r.propertyName||r.serviceName||r.vehicleType||r.kind,date:r.serviceDate||''}))};}
