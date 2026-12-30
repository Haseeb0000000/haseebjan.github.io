// ISO dates remain the storage format; input and calendar use Indian day-first dates.
const pad=n=>String(n).padStart(2,'0');
export function monthISO(year,month){return String(year).padStart(4,'0')+'-'+pad(month);}
export function dayISO(year,month,day){return monthISO(year,month)+'-'+pad(day);}
export function validISO(value,monthOnly=false){
 const match=String(value??'').match(monthOnly?/^(\d{4})-(\d{2})$/:/^(\d{4})-(\d{2})-(\d{2})$/);
 if(!match)return false;
 const [,ys,ms,ds]=match,y=+ys,m=+ms,d=ds?+ds:1;
 if(y<1||y>9999||m<1||m>12||d<1)return false;
 const leap=y%4===0&&(y%100!==0||y%400===0);
 return d<=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31][m-1];
}
export function displayDate(value,monthOnly=false){
 if(!validISO(value,monthOnly))return '';
 const [y,m,d]=value.split('-');return monthOnly?m+'/'+y:d+'/'+m+'/'+y;
}
export function parseDate(value,monthOnly=false){
 const text=String(value??'').trim();
 if(validISO(text,monthOnly))return text;
 const match=text.match(monthOnly?/^(\d{1,2})[/. -](\d{4})$/:/^(\d{1,2})[/. -](\d{1,2})[/. -](\d{4})$/);
 if(!match)return '';
 const iso=monthOnly?monthISO(+match[2],+match[1]):dayISO(+match[3],+match[2],+match[1]);
 return validISO(iso,monthOnly)?iso:'';
}
export function shiftCalendarMonth(value,delta){
 const [y,m]=value.split('-').map(Number),index=(y-1)*12+m-1+delta;
 if(index<0||index>=9999*12)return value;
 return monthISO(Math.floor(index/12)+1,index%12+1);
}
function utcDate(y,m,d){const date=new Date(0);date.setUTCHours(12,0,0,0);date.setUTCFullYear(y,m-1,d);return date;}
export function monthCells(month){
 const [y,m]=month.split('-').map(Number);const first=utcDate(y,m,1),offset=(first.getUTCDay()+6)%7;
 return Array.from({length:42},(_,i)=>{const d=utcDate(y,m,1-offset+i);const iso=dayISO(d.getUTCFullYear(),d.getUTCMonth()+1,d.getUTCDate());return {iso,day:d.getUTCDate(),inMonth:d.getUTCMonth()+1===m&&d.getUTCFullYear()===y};});
}
export function withinBounds(value,min='',max='',monthOnly=false){return validISO(value,monthOnly)&&(!validISO(min,monthOnly)||value>=min)&&(!validISO(max,monthOnly)||value<=max);}
export function localToday(now=new Date()){return dayISO(now.getFullYear(),now.getMonth()+1,now.getDate());}
