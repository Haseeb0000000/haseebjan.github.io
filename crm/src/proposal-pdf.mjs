import {portalSnapshot} from './customer-portal.mjs';
import {canAccess} from '../public/access.mjs';
import {isTrainingRecord} from '../public/workspace-scope.mjs';
import {hashToken} from './customer-upload.mjs';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const today=()=>new Date(Date.now()+19800000).toISOString().slice(0,10);
const money=n=>'INR '+Number(n).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
// Helvetica's WinAnsi encoding supports Western accents, typographic punctuation
// and bullet lists. Keep PDF syntax ASCII by writing non-ASCII bytes as octal escapes.
const windows1252=new Map([...['€','‚','ƒ','„','…','†','‡','ˆ','‰','Š','‹','Œ','Ž','‘','’','“','”','•','–','—','˜','™','š','›','œ','ž','Ÿ']].map((c,i)=>[c,[0x80,0x82,0x83,0x84,0x85,0x86,0x87,0x88,0x89,0x8a,0x8b,0x8c,0x8e,0x91,0x92,0x93,0x94,0x95,0x96,0x97,0x98,0x99,0x9a,0x9b,0x9c,0x9e,0x9f][i]]));
const normalized=s=>String(s??'').normalize('NFC').replace(/\r\n?/g,'\n').replace(/[\u2028\u2029]/g,'\n').replace(/[\u00a0\u2000-\u200a\u202f\u205f\u3000]/g,' ').replace(/[\u200b\u2060\ufeff]/g,'').replace(/₹/g,'INR ').replace(/→/g,' > ').replace(/←/g,' < ').replace(/↔/g,' <-> ').replace(/−/g,'-').replace(/[\u25aa\u25ab\u25cf\u25cb\u25e6\u2043]/g,'•').replace(/✓/g,'[Yes]').replace(/✗/g,'[No]');
const winByte=c=>{const n=c.codePointAt(0);return n>=0x20&&n<=0x7e||n>=0xa0&&n<=0xff?n:windows1252.get(c);};
function pdfLiteral(s){
 return [...s].map(c=>{const n=winByte(c);if(n===undefined)throw Error('This document includes text outside the direct PDF font. Use Print / save PDF for that script.');if(n>=128)return '\\'+n.toString(8).padStart(3,'0');if(c==='\\'||c==='('||c===')')return '\\'+c;return c;}).join('');
}

export function proposalLines(snapshot){
 const lines=[{heading:true,text:'THE HOLIDAY HOST'},{heading:true,text:'Travel proposal'},{text:'Srinagar, Kashmir | care@theholidayhost.in | +91 9186384709'},{text:''}];
 const add=(label,value)=>{if(value!==undefined&&value!==null&&String(value).trim())lines.push({text:label?label+': '+value:String(value)});};
 const heading=text=>lines.push({text:' '},{heading:true,text});
 add('Destination',snapshot.trip.destination);add('Travel date',snapshot.trip.start);add('Travellers',snapshot.travellers);
 for(const q of snapshot.quotes){heading(q.title);add('Quote reference',q.reference+' / v'+q.revision);add('Package total',money(q.total));add('Valid until',q.validUntil);add('Package',q.packageTier);add('Hotel',q.hotelOption);add('Room',q.roomOption);add('Meals',q.mealOption);add('Transport',q.transportOption);add('Additional services',q.extrasOption);}
 const i=snapshot.itinerary;if(i){heading(i.title);add('',i.summary);i.days.forEach((day,index)=>{heading('Day '+(index+1)+' - '+day.title);for(const [key,label] of [['place','Location'],['description',''],['stay','Stay'],['hotelCategory','Hotel category'],['meals','Meals'],['transport','Transport'],['activities','Activities']])add(label,day[key]);});add('Inclusions',i.inclusions);add('Exclusions',i.exclusions);add('Policies',i.policies);add('Traveller notes',i.customerNotes);}
 lines.push({text:' '},{text:'Please contact The Holiday Host to confirm availability and final arrangements.'});return lines;
}
export function makePdf(lines){
 const pages=[[]];let y=760;
 for(const line of lines){
  const text=normalized(line.text);
  
  const max=line.heading?34:52;
  for(const paragraph of text.split(/\r?\n/)){let rest=paragraph.replace(/\t/g,' ');do{let size=rest.length>max?rest.lastIndexOf(' ',max):rest.length;if(size<=0&&rest.length)size=Math.min(max,rest.length);const piece=rest.slice(0,size);rest=rest.slice(size).trimStart();if(y<60){pages.push([]);y=760;}pages.at(-1).push({text:piece,y,heading:line.heading});y-=line.heading?22:15;}while(rest.length);}
 }
 if(pages.length>35)throw Error('This proposal is too long for a direct attachment.');
 const objs=['','<< /Type /Catalog /Pages 2 0 R >>','','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'];
 const esc=pdfLiteral;
 const ids=[];for(const [index,page] of pages.entries()){const id=objs.length,stream=page.map(l=>'BT /'+(l.heading?'F2 15':'F1 10')+' Tf '+(l.heading?'0.03 0.32 0.27':'0.12 0.16 0.20')+' rg 48 '+l.y+' Td ('+esc(l.text)+') Tj ET').join('\n')+'\nBT /F1 9 Tf 0.3 0.4 0.4 rg 48 35 Td (The Holiday Host | Page '+(index+1)+' of '+pages.length+') Tj ET\n';ids.push(id);objs.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents '+(id+1)+' 0 R >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream');}
 objs[2]='<< /Type /Pages /Kids ['+ids.map(id=>id+' 0 R').join(' ')+'] /Count '+ids.length+' >>';
 let pdf='%PDF-1.4\n',offset=[0];for(let i=1;i<objs.length;i++){offset.push(pdf.length);pdf+=i+' 0 obj\n'+objs[i]+'\nendobj\n';}const xref=pdf.length;pdf+='xref\n0 '+objs.length+'\n0000000000 65535 f \n'+offset.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+objs.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';return btoa(pdf);
}
export async function buildAttachment(env,identity,lead,input,{findRecord,fail}){
 if(!input||typeof input!=='object'||(!input.quoteId&&!input.itineraryId)||[input.quoteId,input.itineraryId].some(x=>x&&!uuid.test(x)))fail(400,'Select an approved quotation or itinerary.');
 if(!canAccess(identity,'enquiries',true)||isTrainingRecord(lead))fail(403,'Live lead edit access is required.');
 if(input.quoteId&&!canAccess(identity,'quotes',true)||input.itineraryId&&!canAccess(identity,'itineraries',true))fail(403,'Edit access to the selected document is required.');
 if(identity.role!=='owner'){const grant=await env.WEBSITE_INBOX.prepare('SELECT enabled FROM customer_portal_grants WHERE team_id=? AND lead_id=?').bind(identity.team_id,lead.id).first();if(!identity.permissions||!grant?.enabled)fail(403,'Ask the owner to enable approved document sharing for this customer.');}
 const [q,i]=await Promise.all([input.quoteId?findRecord(env,'quotes',input.quoteId,identity):null,input.itineraryId?findRecord(env,'documents',input.itineraryId,identity):null]);
 if(q&&(q.validUntil&&q.validUntil<today()||isTrainingRecord(q))||i&&isTrainingRecord(i))fail(400,'An expired or training document cannot be sent.');
 try{const snapshot=portalSnapshot(lead,i,q?[q]:[],null),lines=proposalLines(snapshot),fileblob=makePdf(lines),filename=q&&i?'Holiday-Host-Travel-Proposal.pdf':q?'Holiday-Host-Quotation.pdf':'Holiday-Host-Itinerary.pdf';return {filename,fileblob,mimetype:'application/pdf',fingerprint:await hashToken(JSON.stringify([lead.id,lead.email,input.quoteId||'',input.itineraryId||'',fileblob])),preview:lines};}catch(error){fail(400,error.message);}
}
