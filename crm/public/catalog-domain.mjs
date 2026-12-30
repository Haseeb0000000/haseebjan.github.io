import {tripFields,dayLabels,validateItinerary,parsePastedItinerary,itineraryKind} from './sales-domain.mjs';
export const catalogTypes=['Trip package','Day block','Service item'];
const dayFields=['title','description',...Object.keys(dayLabels)];
const clean=(obj,keys)=>Object.fromEntries(keys.map(k=>[k,typeof obj?.[k]==='string'?obj[k].trim():'']));
export function cleanPlan(plan,dayIndex){
 const days=dayIndex===undefined?plan.days:[plan.days?.[dayIndex]];
 return {...(dayIndex===undefined?clean(plan,tripFields):{}),days:(days||[]).map(d=>clean(d,dayFields))};
}
export function catalogPlan(record){
 if(!['Trip package','Day block'].includes(record.kind))throw Error('Choose a travel plan.');
 return record.plan?cleanPlan(record.plan):cleanPlan(parsePastedItinerary(record.body));
}
export function makeCatalogRecord({kind,title,destination='',season='',unit='',body='',plan}){
 const base={kind,title:title.trim(),destination:destination.trim(),season:season.trim(),recordType:'travel-library'};
 if(kind==='Service item')return {...base,unit:unit.trim(),body:body.trim()||'Confirm the applicable rate before quoting.'};
 const cleaned=cleanPlan(plan);
 return {...base,body:cleaned.days.map((d,i)=>'Day '+(i+1)+': '+d.title).join('\n'),plan:cleaned};
}
export function validateCatalog(record){
 if(record.recordType!=='travel-library')return;
 if(!catalogTypes.includes(record.kind)||typeof record.title!=='string'||!record.title.trim()||record.title.length>200)throw Error('Choose a category and enter a title of up to 200 characters.');
 for(const k of ['destination','season','unit'])if(record[k]!==undefined&&(typeof record[k]!=='string'||record[k].length>200))throw Error('Keep library labels under 200 characters.');
 if(record.kind==='Service item'){
  if(!['Per person','Per room/night','Per vehicle/day','Per trip','Per entry','Per service'].includes(record.unit))throw Error('Choose a service unit.');
  if(record.plan!==undefined)throw Error('Service items cannot hold itinerary data.');
 }else{
  const p=record.plan;
  if(!p||!Array.isArray(p.days)||Object.keys(p).some(k=>k!=='days'&&!tripFields.includes(k))||p.days.some(d=>!d||Object.keys(d).some(k=>!dayFields.includes(k))))throw Error('Invalid reusable plan fields.');
  validateItinerary({...p,title:record.title,enquiryId:'library',reviewStatus:'Draft'});
  if(record.kind==='Day block'&&p.days.length!==1)throw Error('A destination block contains exactly one day.');
 }
 if(new TextEncoder().encode(JSON.stringify(record)).length>35000)throw Error('This library entry is too long. Split it into shorter entries.');
}
export function draftFromCatalog(record,leadId){
 if(record.kind!=='Trip package'||!leadId)throw Error('Choose a package and a lead.');
 const plan=catalogPlan(record);
 return {...plan,recordType:itineraryKind,enquiryId:leadId,title:record.title,kind:'Itinerary',status:'Received',reviewStatus:'Draft',version:1,sourceMode:'Travel library',notes:''};
}
