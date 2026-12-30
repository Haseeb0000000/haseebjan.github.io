const dateOK=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T12:00:00Z'))&&new Date(s+'T12:00:00Z').toISOString().slice(0,10)===s;
export const rateUnits=['Room/night','Vehicle/day','Per person','Per service'];
const dateRange=(start,end)=>{if(!dateOK(start)||!dateOK(end)||end<start)throw Error('Choose a valid first and last service date.');const days=[];for(let d=new Date(start+'T12:00:00Z');d.toISOString().slice(0,10)<=end;d.setUTCDate(d.getUTCDate()+1)){if(days.length>=90)throw Error('Use up to 90 service days.');days.push(d.toISOString().slice(0,10));}return days};
const rateKey=r=>JSON.stringify([r.category.trim().toLowerCase(),r.meal.trim().toLowerCase(),r.unit]);
export function validateSupplierExtras(row){
 if(row.photos!==undefined){if(!Array.isArray(row.photos)||row.photos.length>3||row.photos.some(p=>typeof p!=='string'||p.length>8500||!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(p)))throw Error('Use up to three small JPEG property photos.');}
 if(new TextEncoder().encode(JSON.stringify(row)).length>35000)throw Error('This supplier record is too large. Remove a photo or shorten notes.');
 if(row.rateBands===undefined)return;
 if(!Array.isArray(row.rateBands)||row.rateBands.length>24)throw Error('Use up to 24 seasonal rates per supplier.');
 for(const r of row.rateBands){
  if(!r||typeof r!=='object'||Object.keys(r).some(k=>!['category','meal','unit','start','end','rate','checked','confirmedOn'].includes(k))||typeof r.category!=='string'||!r.category.trim()||r.category.length>100||typeof r.meal!=='string'||r.meal.length>100||!rateUnits.includes(r.unit)||!dateOK(r.start)||!dateOK(r.end)||r.end<r.start||typeof r.rate!=='number'||!Number.isFinite(r.rate)||r.rate<0||r.rate>10000000||typeof r.checked!=='boolean'||(r.checked&&!dateOK(r.confirmedOn))||(r.confirmedOn&&!dateOK(r.confirmedOn)))throw Error('Complete each seasonal rate with category, basis, travel dates and a valid INR amount. Checked rates need a confirmation date.');
 }
 for(let i=0;i<row.rateBands.length;i++)for(let j=i+1;j<row.rateBands.length;j++){const a=row.rateBands[i],b=row.rateBands[j];if(rateKey(a)===rateKey(b)&&a.start<=b.end&&b.start<=a.end)throw Error('Seasonal rate dates overlap for the same category, meal and unit.');}
}
export function rateGroups(supplier){return [...new Map((supplier.rateBands||[]).map(r=>[rateKey(r),{key:rateKey(r),category:r.category,meal:r.meal,unit:r.unit}])).values()]}
export function costFromRates(supplier,key,start,end,quantity,now){
 validateSupplierExtras(supplier);
 const qty=Number(quantity);if(!Number.isInteger(qty)||qty<1||qty>1000)throw Error('Enter a quantity from 1 to 1,000.');
 const bands=(supplier.rateBands||[]).filter(r=>rateKey(r)===key),unit=bands[0]?.unit;if(!unit)throw Error('Choose a recorded rate category.');
 const dates=dateRange(start,end);if(!['Room/night','Vehicle/day'].includes(unit)&&dates.length!==1)throw Error('For per-person or per-service rates choose the same first and last date.');
 const selected=dates.map(date=>{const band=bands.find(r=>r.start<=date&&r.end>=date&&r.checked&&r.confirmedOn<=now);if(!band)throw Error('No checked rate covers '+date+'. Confirm with the supplier first.');return {date,band};});
 const chunks=[];for(const {date,band} of selected){const last=chunks.at(-1);if(last?.band===band){last.end=date;last.days++;}else chunks.push({band,start:date,end:date,days:1});}
 return chunks.map(({band,start,end,days})=>{const count=qty*days;if(count>1000)throw Error('Split this cost into smaller quantities.');return {label:[supplier.name,band.category,band.meal,band.unit,start+(end!==start?' to '+end:'')].filter(Boolean).join(' · ').slice(0,200),qty:count,rate:band.rate};});
}
// This is a record of assignments, not live inventory. Check-out is exclusive.
export function supplierAllocations(supplierId,ops,bookings,dates){
 const active=new Map(bookings.filter(b=>['Pending confirmation','Confirmed','Travelling','Completed'].includes(b.status)).map(b=>[b.id,b]));
 const rows=ops.filter(r=>r.supplierId===supplierId&&active.has(r.bookingId)&&!r.checklistKey&&['Hotel','Houseboat','Room allocation','Airport pickup','Vehicle'].includes(r.kind)&&dateOK(r.serviceDate));
 return dates.map(date=>({date,rows:rows.filter(r=>r.serviceDate<=date&&(r.serviceEnd&&dateOK(r.serviceEnd)?(['Hotel','Houseboat','Room allocation'].includes(r.kind)?date<r.serviceEnd:date<=r.serviceEnd):date===r.serviceDate)).map(r=>({id:r.id,title:r.title,status:r.status,bookingId:r.bookingId,roomCount:Number(r.roomCount)||0,kind:r.kind}))}));
}
export const pdfThemes=['alpine','photo','classic','compact'];
export const pdfColors=['forest','navy','burgundy','charcoal'];
export function validatePdfDesign(r){
 if(r.recordType!=='pdf-design')return;
 if(r.kind!=='PDF design'||typeof r.title!=='string'||!r.title.trim()||r.title.length>100||!r.design||Object.keys(r.design).some(k=>!['theme','color','photos','tagline','footer'].includes(k))||!pdfThemes.includes(r.design.theme)||!pdfColors.includes(r.design.color)||typeof r.design.photos!=='boolean'||typeof r.design.tagline!=='string'||r.design.tagline.length>100||typeof r.design.footer!=='string'||r.design.footer.length>200)throw Error('Choose a valid document design and keep your wording short.');
}
export function guidedRoute(places){if(!Array.isArray(places)||places.length>30||places.some(x=>typeof x!=='string'||x.length>100))throw Error('Enter up to 30 daily route suggestions.');const route=places.map((p,i)=>p.trim()?'Day '+(i+1)+': '+p.trim():'').filter(Boolean).join('\n');if(route.length>800)throw Error('Keep the combined route under 800 characters.');return route;}
