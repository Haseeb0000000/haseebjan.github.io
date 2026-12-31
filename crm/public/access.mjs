export const employeeModules=[['enquiries','Leads & customers'],['tasks','Follow-ups'],['quotes','Quotations — includes internal costing'],['bookings','Bookings'],['suppliers','Suppliers & rates'],['operations','Trip operations'],['itineraries','Itinerary studio'],['documents','Documents'],['templates','Templates'],['assistant','AI itinerary planning']];
export const staffDefaults=Object.fromEntries(employeeModules.map(([key])=>[key,'edit']));
const ownerOnly=new Set(['payments','accounting','campaigns','settings','reports','activity','employees','customer-portal']);
export function moduleFor(type,row={}){return type==='documents'&&row.recordType==='travel-itinerary'?'itineraries':type==='interactions'?'enquiries':type;}
export function canAccess(member,module,write=false){
 if(member?.active===false)return false;if(member?.role==='owner')return true;
 if(!member||ownerOnly.has(module))return false;
 const level=(member.permissions??staffDefaults)[module]||'none';
 return write?level==='edit':['view','edit'].includes(level);
}
export function validateEmployee(input){
 if(typeof input.name!=='string'||!input.name.trim()||input.name.length>100)throw Error('Enter the employee’s name, up to 100 characters.');
 if(input.email!==undefined&&(typeof input.email!=='string'||input.email.length>254||!/^\S+@\S+\.\S+$/.test(input.email)))throw Error('Enter a valid email address.');
 if(typeof input.active!=='boolean')throw Error('Choose whether access is active.');
 if(!input.permissions||Array.isArray(input.permissions)||typeof input.permissions!=='object')throw Error('Choose the employee’s access.');
 const valid=new Set(employeeModules.map(([key])=>key));for(const [key,value]of Object.entries(input.permissions))if(!valid.has(key)||!['none','view','edit'].includes(value))throw Error('Invalid employee permission.');
 const permissions=Object.fromEntries(employeeModules.map(([key])=>[key,input.permissions[key]||'none']));
 if(['tasks','quotes','bookings','operations','itineraries','documents'].some(key=>permissions[key]!=='none')&&permissions.enquiries==='none')throw Error('These work areas need at least view access to Leads.');
 if(permissions.operations!=='none'&&permissions.bookings==='none')throw Error('Trip operations needs at least view access to Bookings.');
 if(permissions.bookings==='edit'&&permissions.quotes==='none')throw Error('Editing Bookings needs at least view access to Quotations.');
 if(permissions.assistant!=='none'&&(permissions.enquiries==='none'||permissions.itineraries!=='edit'))throw Error('AI planning needs Leads access and edit access to Itinerary studio.');
 return {display_name:input.name.trim(),active:input.active,permissions};
}
export function canViewSection(member,section){
 if(['overview','search'].includes(section))return member?.active!==false;
 if(['customers','pipeline'].includes(section))section='enquiries';
 if(['catalog','pdf-designs'].includes(section))section='templates';if(section==='supplier-calendar')section='suppliers';
 if(section==='calendar')return ['tasks','bookings','operations'].some(key=>canAccess(member,key));
 if(section==='customer-portal')return member?.role==='owner'&&member.active!==false||member?.role==='staff'&&!!member.permissions&&canAccess(member,'enquiries',true)&&(canAccess(member,'itineraries',true)||canAccess(member,'quotes',true));
 return canAccess(member,section);
}

