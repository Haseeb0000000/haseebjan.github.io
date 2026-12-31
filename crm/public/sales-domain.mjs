export const itineraryKind='travel-itinerary';
const digits=x=>String(x||'').replace(/\D/g,'');
const canonicalPhone=x=>{const p=digits(x);return p.length===10?'91'+p:p;};
export function matchingContacts(rows,record){const p=canonicalPhone(record.phone),mail=String(record.email||'').trim().toLowerCase();return rows.filter(r=>r.id!==record.id&&((p&&canonicalPhone(r.phone)===p)||(mail&&String(r.email||'').trim().toLowerCase()===mail)));}
export function leadFacts(lead,data,now){const notes=(data.interactions||[]).filter(x=>x.enquiryId===lead.id).sort((a,b)=>String(b.date).localeCompare(String(a.date)));const tasks=data.tasks.filter(t=>t.enquiryId===lead.id&&!t.done).sort((a,b)=>a.due.localeCompare(b.due));const checks=[['Contact',Boolean(lead.phone||lead.email)],['Travel date',Boolean(lead.start)],['Group size',Number(lead.travellers)>0],['Budget',Boolean(lead.budget)],['Trip preference',Boolean(lead.trip)]];return {checks,qualified:checks.filter(x=>x[1]).length,next:tasks[0],lastContact:notes[0]?.date||'',needsReply:lead.stage==='New'&&!notes.length,overdue:tasks.some(t=>t.due<now),open:!['Booked','Lost / postponed'].includes(lead.stage)};}
export function filterLeads(data,{query='',filter='all',source='',sort='newest',now}={}){let rows=data.enquiries.filter(l=>{const f=leadFacts(l,data,now);return (!query||[l.name,l.phone,l.email,l.trip,l.destination,l.tags,l.assignee].join(' ').toLowerCase().includes(query.toLowerCase()))&&(!source||l.source===source)&&(filter==='all'||filter==='reply'&&f.needsReply||filter==='due'&&f.next?.due<=now||filter==='priority'&&l.priority==='High'&&f.open||filter==='unassigned'&&!l.assignee&&f.open);});return rows.sort((a,b)=>sort==='name'?a.name.localeCompare(b.name):sort==='travel'?String(a.start||'9999').localeCompare(String(b.start||'9999')):String(b.createdAt||b.id).localeCompare(String(a.createdAt||a.id)));}
export function validateItinerary(r){if(!r.title?.trim()||!r.enquiryId)throw Error('Choose a lead and name the itinerary.');if(!['Draft','Ready to share'].includes(r.reviewStatus))throw Error('Choose an itinerary review status.');if(!Array.isArray(r.days)||!r.days.length||r.days.length>30)throw Error('An itinerary needs between 1 and 30 days.');for(const d of r.days){if(!d.title?.trim()||!d.description?.trim())throw Error('Give each day a title and a plan.');for(const [k,v] of Object.entries(d))if(typeof v!=='string'||v.length>6000)throw Error('Check the day details.');}for(const k of ['title','notes',...tripFields])if(r[k]!==undefined&&(typeof r[k]!=='string'||r[k].length>10000))throw Error('Check the itinerary text.');return r;}
export function fromTemplate(template,lead){return {recordType:itineraryKind,enquiryId:lead.id,title:template.name+' · '+lead.name,kind:'Itinerary',status:'Received',reviewStatus:'Draft',version:1,sourceMode:'Route template',templateSlug:template.slug,summary:template.route||'',inclusions:'',exclusions:'',notes:'',days:template.itinerary.map(d=>({title:d.title||d.place||'Day plan',place:d.place||'',description:d.description||'',stay:d.stay||'',meals:'',transport:''}))};}
export function itineraryRevision(old,next){const normalizedDays=r=>(r.days||[]).map(d=>['title','place','description','stay','meals','transport','activities','hotelCategory'].map(k=>String(d[k]??'').replace(/\r\n?/g,'\n')));const changed=['title','enquiryId',...tripFields].some(k=>String(old[k]??'')!==String(next[k]??''))||JSON.stringify(normalizedDays(old))!==JSON.stringify(normalizedDays(next));return old.reviewStatus==='Ready to share'&&changed?{...next,id:undefined,createdAt:undefined,updatedAt:undefined,parentItineraryId:old.id,version:(old.version||1)+1,reviewStatus:'Draft'}:{...next,version:old.version||1};}
export function itineraryText(r){return [r.title,...tripFields.slice(0,5).map(k=>r[k]?tripLabels[k]+': '+r[k]:''),...r.days.map((d,i)=>'Day '+(i+1)+' · '+d.title+'\n'+d.description+Object.entries(dayLabels).map(([k,label])=>d[k]?'\n'+label+': '+d[k]:'').join('')),...tripFields.slice(5).map(k=>r[k]?tripLabels[k]+': '+r[k]:'')].filter(Boolean).join('\n\n');}
export const itinerarySchema={type:'object',additionalProperties:false,properties:{title:{type:'string'},summary:{type:'string'},days:{type:'array',minItems:1,maxItems:30,items:{type:'object',additionalProperties:false,properties:Object.fromEntries(['title','place','description','stay','meals','transport'].map(k=>[k,{type:'string'}])),required:['title','place','description','stay','meals','transport']}}},required:['title','summary','days']};


export const tripFields=['summary','pickup','dropoff','flights','highlights','inclusions','exclusions','policies','customerNotes'];
export const tripLabels={summary:'Overview',pickup:'Pickup',dropoff:'Drop-off',flights:'Flight information',highlights:'Highlights',inclusions:'Included',exclusions:'Not included',policies:'Policies',customerNotes:'Traveller notes'};
export const dayLabels={place:'Route',stay:'Stay',meals:'Meals',transport:'Transport',activities:'Activities',hotelCategory:'Hotel category'};
export const reusableKinds=['Trip package','Day block'];
export function parsePastedItinerary(text){
 if(typeof text!=='string'||text.length>60000)throw Error('Paste up to 60,000 characters.');
 const result={days:[]};let current=null,section='',prefix=[];
 const dayHeading=/^\s*(?:#{1,4}\s*)?day\s*0*(\d{1,2})\s*(?:[:.·–—-]\s*|\s+|$)(.*)$/i;
 const sectionMap=Object.fromEntries(Object.entries(tripLabels).map(([k,v])=>[v.toLowerCase(),k]));Object.assign(sectionMap,{inclusions:'inclusions',exclusions:'exclusions','terms and conditions':'policies'});
 const dayMap=Object.fromEntries(Object.entries(dayLabels).map(([k,v])=>[v.toLowerCase(),k]));Object.assign(dayMap,{location:'place',hotel:'stay','overnight stay':'stay','meal plan':'meals',transfers:'transport'});
 const append=(obj,k,line)=>{obj[k]=[obj[k],line].filter(Boolean).join('\n');};
 for(const raw of text.replace(/\r/g,'').split('\n')){
  const line=raw.trim();if(!line)continue;const heading=line.match(dayHeading);
  if(heading){if(Number(heading[1])!==result.days.length+1||result.days.length>=30)throw Error('Use consecutive headings Day 1, Day 2, up to Day 30.');current={title:heading[2].trim()||'Day '+heading[1],description:''};result.days.push(current);section='';continue;}
  const colon=line.indexOf(':'),key=(colon<0?line:line.slice(0,colon)).toLowerCase(),value=colon<0?'':line.slice(colon+1).trim();
  if(sectionMap[key]){section=sectionMap[key];current=null;if(value)append(result,section,value);continue;}
  if(current&&dayMap[key]&&colon>=0){append(current,dayMap[key],value);continue;}
  if(current)append(current,'description',line);else if(section)append(result,section,line);else prefix.push(line);
 }
 if(!result.days.length)throw Error('No day headings found. Use Day 1: Arrival, Day 2: Sightseeing, and so on.');
 if(prefix.length&&!result.summary)result.summary=prefix.join('\n');
 validateItinerary({...result,title:'Imported itinerary',enquiryId:'local',reviewStatus:'Draft'});return result;
}
export function buildAiTripInstruction({destination='',style='',pace='',route='',instruction='',dayCount}){
 if(!Number.isInteger(dayCount)||dayCount<1||dayCount>30)throw Error('Choose 1–30 days.');
 const text=[destination&&'Destination: '+destination,style&&'Trip style: '+style,pace&&'Pace: '+pace,route.trim()&&'Preferred daily route (not confirmations):\n'+route.trim(),instruction.trim()].filter(Boolean).join('\n');
 if(text.length>1200)throw Error('The combined AI instructions must be under 1,200 characters.');return text;
}
export function reusableText(plan,index){
 const payload=index===undefined?{...plan,title:''}:{title:'',days:[plan.days[index]]};
 const content=itineraryText(payload);
 if(!content.trim()||content.length>10000)throw Error('Reusable templates must be at most 10,000 characters. Save individual days for longer plans.');
 parsePastedItinerary(content);return content;
}
