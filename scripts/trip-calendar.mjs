export function businessDate(now=new Date()){
 return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
}
export function upcomingDates(dates=[],now=new Date()){
 const today=businessDate(now);
 return dates.filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d.date)&&d.date>=today).sort((a,b)=>a.date.localeCompare(b.date));
}
