import {validateRecord} from './domain.mjs';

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
