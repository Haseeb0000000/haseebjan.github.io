// Pure, local UI models. They receive only records already visible to this session.
const iso=d=>d.toISOString().slice(0,10);
export function shiftMonth(month,offset){
 const [y,m]=month.split('-').map(Number);
 return new Date(Date.UTC(y,m-1+offset,1,12)).toISOString().slice(0,7);
}
export function monthDays(month){
 const [y,m]=month.split('-').map(Number);
 const first=new Date(Date.UTC(y,m-1,1,12)),start=new Date(first);
 start.setUTCDate(1-(first.getUTCDay()+6)%7);
 const last=new Date(Date.UTC(y,m,0,12));
 const days=[];
 for(let d=new Date(start);d<=last||days.length%7;d.setUTCDate(d.getUTCDate()+1)){
  const date=iso(d);days.push({date,number:d.getUTCDate(),inMonth:date.startsWith(month)});
 }
 return days;
}
export function leadSnapshot(leads,stages,period,now){
 const lower=new Date(now+'T12:00:00Z');
 lower.setUTCDate(lower.getUTCDate()-(period==='30'?29:89));
 const selected=leads.filter(r=>{
  if(period==='all')return true;
  const date=String(r.createdAt||'').slice(0,10);
  return date>=iso(lower)&&date<=now;
 });
 const count=selected.length,booked=selected.filter(r=>r.stage==='Booked').length;
 const sourceCounts=new Map();
 for(const r of selected){const source=String(r.source||'Not recorded');sourceCounts.set(source,(sourceCounts.get(source)||0)+1);}
 return {count,booked,rate:count?Math.round(booked*100/count):0,stages:stages.map(name=>({name,count:selected.filter(r=>r.stage===name).length})),sources:[...sourceCounts].map(([name,count])=>({name,count})).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name))};
}
