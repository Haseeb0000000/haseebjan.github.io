// Derived operational views only. Never invent inventory, prices, tax or cash movements.
import {rateGroups,costFromRates} from './enhancements-domain.mjs';
import {quoteTotals} from './domain.mjs';
export function tripSchedule(plan,lead={}){
 const start=String(lead?.start||''),date=/^\d{4}-\d{2}-\d{2}$/.test(start)&&Number.isFinite(Date.parse(start+'T12:00Z'))?new Date(start+'T12:00Z'):null;
 const days=(plan.days||[]).map((d,i)=>{
 const dt=date?new Date(date.getTime()+86400000*i).toISOString().slice(0,10):'';
 return {index:i,date:dt,title:d.title||'Untitled day',place:d.place||'',complete:Boolean(d.title?.trim()&&d.description?.trim()),stay:d.stay||''};
 });
 return {days,complete:days.filter(d=>d.complete).length,nights:Math.max(0,days.length-1),end:days.at(-1)?.date||'',durationMismatch:Number(lead?.durationDays)>0&&Number(lead.durationDays)!==days.length};
}
export function quoteDesk(quotes,now){
 const rows=quotes.map(q=>({...q,expired:Boolean(q.validUntil&&q.validUntil<now&&['Draft','Sent'].includes(q.status)),total:quoteTotals(q).total}));
 return {rows,drafts:rows.filter(q=>q.status==='Draft').length,awaiting:rows.filter(q=>q.status==='Sent'&&!q.expired).length,expired:rows.filter(q=>q.expired).length,accepted:rows.filter(q=>q.status==='Accepted').length};
}
export function hotelRateComparison(suppliers,{arrival,departure,rooms,location='',now}){
 const valid=v=>/^\d{4}-\d{2}-\d{2}$/.test(v||'')&&Number.isFinite(Date.parse(v+'T12:00Z'))&&new Date(v+'T12:00Z').toISOString().slice(0,10)===v;
 if(!valid(arrival)||!valid(departure)||departure<=arrival)throw Error('Departure must be after a valid arrival date.');
 const nights=Math.round((Date.parse(departure)-Date.parse(arrival))/86400000),qty=Number(rooms);
 if(nights>90||!Number.isInteger(qty)||qty<1||qty>100||nights*qty>1000)throw Error('Choose 1–90 nights and 1–100 rooms, with at most 1,000 room-nights.');
 const last=new Date(Date.parse(departure)-86400000).toISOString().slice(0,10);
 const results=[];
 for(const s of suppliers.filter(s=>['Hotel','Houseboat'].includes(s.type)&&(!location||s.location===location))){
  for(const g of rateGroups(s).filter(g=>g.unit==='Room/night')){
   try{const lines=costFromRates(s,g.key,arrival,last,qty,now);results.push({supplierId:s.id,name:s.name,location:s.location,category:g.category,meal:g.meal,nights,rooms:qty,total:lines.reduce((n,r)=>n+Math.round(r.rate*100)*r.qty,0)/100,lines});}
   catch{results.push({supplierId:s.id,name:s.name,location:s.location,category:g.category,meal:g.meal,nights,rooms:qty,total:null,lines:[]});}
  }
 }
 return results.sort((a,b)=>(a.total??Infinity)-(b.total??Infinity)||a.name.localeCompare(b.name));
}
export function monthlyCashActivity(data,month){
 if(!/^\d{4}-(?:0[1-9]|1[0-2])$/.test(month))throw Error('Choose a valid month.');
 const inMonth=r=>String(r.date||'').slice(0,7)===month;
 const cents=r=>Math.round(Number(r.amount||0)*100);
 const ledger=(data.payments||[]).filter(r=>inMonth(r)&&r.status==='Verified');
 const sum=(rows,kind)=>rows.filter(r=>r.kind===kind).reduce((n,r)=>n+cents(r),0)/100;
 const receipts=sum(ledger,'Customer receipt'),refunds=sum(ledger,'Customer refund'),supplierPayments=sum(ledger,'Supplier payment');
 const costs=(data.accounting||[]).filter(r=>inMonth(r)&&r.status==='Recorded'&&['Supplier bill','Trip expense','Business overhead'].includes(r.kind));
 const billed=sum(costs,'Supplier bill'),expenses=sum(costs,'Trip expense'),overhead=sum(costs,'Business overhead');
 return {month,receipts,refunds,supplierPayments,netLedger:(Math.round(receipts*100)-Math.round(refunds*100)-Math.round(supplierPayments*100))/100,billed,expenses,overhead,ledger,costs};
}
