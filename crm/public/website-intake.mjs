import {validateRecord} from './domain.mjs';
import {validDate} from './features-domain.mjs';

// Parse only the structured message produced by the website (not arbitrary email).
// The original form's consent is for trip contact, not future marketing.
export function parseWebsiteEnquiry(text){
 const message=String(text??'').replace(/\r\n?/g,'\n');
 if(message.length>15000)throw Error('Paste only the website enquiry message (up to 15,000 characters).');
 const intro='Hello The Holiday Host,\n\nI would like to discuss a trip.\n\n';
 const start=message.indexOf(intro);
 if(start<0)throw Error('Copy the complete enquiry message starting with “Hello The Holiday Host,”.');
 const lines=message.slice(start+intro.length).split('\n');
 const labels=['Name','Phone','Email','Destination','Journey','Travellers','Preferred start date','Travelling from','Children’s ages','Land budget / person','Stay preference','Travel pace'];
 const fields=Object.fromEntries(labels.map((label,index)=>{
  const line=lines[index]||'',prefix=label+': ';
  if(!line.startsWith(prefix))throw Error('Missing '+label+'. Copy the complete original enquiry message.');
  return [label,line.slice(prefix.length).trim()];
 }));
 if(lines[labels.length]!==''||lines[labels.length+1]!=='Preferences:')throw Error('The preferences section is missing.');
 const footer='\n\nPlease share a suggested itinerary and a quote for my trip.';
 const preferences=lines.slice(labels.length+2).join('\n'),end=preferences.lastIndexOf(footer);
 if(end<0)throw Error('The enquiry message appears incomplete.');
 const f=fields,phone=f.Phone,email=f.Email,region=f.Destination;
 if(!f.Name||!f.Journey||!/^\+?[\d\s().-]{7,30}$/.test(phone)||phone.replace(/\D/g,'').length<7||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error('Check the name, journey, phone and email in the original enquiry.');
 if(!['Kashmir','Ladakh','Jammu','Combined journey','Kashmir & Ladakh'].includes(region))throw Error('The enquiry has an unrecognised destination. Add it manually.');
 if(!/^\d{1,3}$/.test(f.Travellers))throw Error('Check the traveller count.');
 const row={
  name:f.Name,phone,email,destination:region==='Combined journey'?'To discuss':region,trip:f.Journey,
  travellers:Number(f.Travellers),start:f['Preferred start date']==='Flexible'?'':f['Preferred start date'],
  budget:f['Land budget / person']==='To discuss'?'':f['Land budget / person'],
  stage:'New',priority:'Normal',source:'Website',sourceDetail:'Website enquiry message',marketingConsent:false,
  hotelPreference:f['Stay preference']==='To discuss'?'':f['Stay preference'],
  notes:labels.slice(7).map(label=>label+': '+f[label]).concat(region==='Combined journey'?['Destination: Combined journey (confirm regions)']:[],['','Preferences:',preferences.slice(0,end).trim()]).join('\n')
 };
 if(!row.start&&f['Preferred start date']!=='Flexible')throw Error('Check the preferred start date.');
 return validateRecord('enquiries',row);
}

// Private, deterministic first pass. Never sends a customer's message to an AI service.
// Ambiguous dates, counts and names remain blank for staff to review.
export function parseIncomingEnquiry(input){
 const message=String(input??'').replace(/\r\n?/g,'\n').trim();
 if(!message||message.length>9500)throw Error('Paste a message between 1 and 9,500 characters.');
 if(message.includes('Hello The Holiday Host,\n\nI would like to discuss a trip.'))return {...parseWebsiteEnquiry(message),_intakeReview:'Website fields extracted. Review all details before saving.'};
 const line=(labels)=>message.match(new RegExp('^\\s*(?:'+labels+')\\s*[:=–—-]\\s*(.+)$','im'))?.[1]?.trim()||'';
 const name=line('name|traveller name|customer name')||message.match(/\b(?:my name is|this is)\s+([A-Za-z][A-Za-z .'-]{1,65})(?=[,.!\n]|$)/i)?.[1]?.trim()||'';
 const email=(line('email|e-mail')||message).match(/[^\s@<>(),;:]+@[^\s@<>(),;:]+\.[a-z]{2,}/i)?.[0]||'';
 const phoneText=line('phone|mobile|contact(?: number)?|whatsapp');
 const phone=(phoneText||message).match(/(?:\+91[ -]?)?[6-9]\d{4}[ -]?\d{5}\b|\+[1-9]\d{0,2}[ -]?(?:\d[ -]?){7,13}\d\b/)?.[0]||'';
 const regions=[...new Set((message.match(/\b(?:Kashmir|Ladakh|Jammu)\b/gi)||[]).map(x=>x[0].toUpperCase()+x.slice(1).toLowerCase()))];
 const destination=regions.length===1?regions[0]:regions.length===2&&regions.includes('Kashmir')&&regions.includes('Ladakh')?'Kashmir & Ladakh':'To discuss';
 const explicit=line('travellers|travelers|guests|pax|people|total travellers');
 const count=explicit.match(/^\d{1,3}(?:\s|$)/)?.[0]||message.match(/\b(\d{1,3})\s*(?:pax|travellers|travelers|people|guests|persons)\b/i)?.[1];
 const adults=message.match(/\b(\d{1,2})\s*adults?\b/i)?.[1],children=message.match(/\b(\d{1,2})\s*(?:children|kids|child)\b/i)?.[1];
 const tickets=count?Number(count):adults!==undefined?Number(adults)+Number(children||0):'';
 const travellers=Number.isInteger(tickets)&&tickets>=1&&tickets<=100?tickets:'';
 const dateText=line('preferred start date|start date|travel date|arrival date|date')||message;
 let start=dateText.match(/\b20\d{2}-\d{2}-\d{2}\b/)?.[0]||'';
 if(!validDate(start)){const dm=dateText.match(/\b(\d{1,2})[ /.-]+(\d{1,2})[ /.-]+(20\d{2})\b/);start=dm?dm[3]+'-'+dm[2].padStart(2,'0')+'-'+dm[1].padStart(2,'0'):'';if(!validDate(start))start='';}
 const named=dateText.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s*,?\s*(20\d{2})\b/i);
 if(!start&&named){const m=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'].indexOf(named[2].slice(0,3).toLowerCase())+1;const d=named[3]+'-'+String(m).padStart(2,'0')+'-'+named[1].padStart(2,'0');if(validDate(d))start=d;}
 const duration=Number(message.match(/\b(\d{1,2})\s*(?:days?|D\s*\/|d\s*\/)/i)?.[1]||0);
 const trip=line('journey|package|trip type|interest')||message.match(/\b(?:winter honeymoon|honeymoon|family trip|family holiday|women-only trip|trekking|winter tour|group tour)\b/i)?.[0]||'';
 const budget=line('budget(?: per person)?|land budget(?: \/ person)?')||message.match(/\b(?:budget(?: is| of)?|around)\s*[:=]?\s*((?:₹|INR|Rs\.?\s*)?\s*\d[\d,.]*(?:\s*(?:k|thousand|lakh))?(?:\s*(?:per person|total|per couple))?)/i)?.[1]||'';
 const hotelPreference=line('hotel preference|stay preference|hotel category')||message.match(/\b(?:3|4|5)[ -]?star(?: hotels?)?\b|\b(?:deluxe|luxury|budget) hotels?\b/i)?.[0]||'';
 const result={name:name.slice(0,150),phone,email,destination,trip,start,travellers,budget,hotelPreference,stage:'New',priority:'Normal',source:'WhatsApp — entered manually',sourceDetail:'Pasted enquiry · review required',marketingConsent:false,notes:message,durationDays:duration>=1&&duration<=30?duration:'',childCount:children!==undefined&&travellers!==''&&Number(children)<=travellers?Number(children):''};
 const missing=[!name?'customer name':'',!travellers?'traveller count':'',!start?'travel date':'',destination==='To discuss'?'destination':''].filter(Boolean);
 result._intakeReview='Review extracted fields against the original message. '+(missing.length?'Confirm missing details: '+missing.join(', ')+'.':'Dates, count and prices are not independently verified.');
 return result;
}
