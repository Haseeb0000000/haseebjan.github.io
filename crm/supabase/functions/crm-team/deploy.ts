// Generated from public/access.mjs and crm-team/index.ts; no external imports.
const employeeModules=[['enquiries','Leads & customers'],['tasks','Follow-ups'],['quotes','Quotations — includes internal costing'],['bookings','Bookings'],['suppliers','Suppliers & rates'],['operations','Trip operations'],['itineraries','Itinerary studio'],['documents','Documents'],['templates','Templates'],['assistant','AI itinerary planning']];
const staffDefaults=Object.fromEntries(employeeModules.map(([key])=>[key,'edit']));
const ownerOnly=new Set(['payments','campaigns','settings','reports','activity','employees']);
function moduleFor(type,row={}){return type==='documents'&&row.recordType==='travel-itinerary'?'itineraries':type==='interactions'?'enquiries':type;}
function canAccess(member,module,write=false){
 if(member?.active===false)return false;if(member?.role==='owner')return true;
 if(!member||ownerOnly.has(module))return false;
 const level=(member.permissions??staffDefaults)[module]||'none';
 return write?level==='edit':['view','edit'].includes(level);
}
function validateEmployee(input){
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
function canViewSection(member,section){
 if(['overview','search'].includes(section))return member?.active!==false;
 if(['customers','pipeline'].includes(section))section='enquiries';
 if(section==='calendar')return ['tasks','bookings','operations'].some(key=>canAccess(member,key));
 return canAccess(member,section);
}

// Runs only in the dedicated Holiday Host Supabase project. Administrative
// credentials are built-in Edge Function secrets and never leave this server.

const origin='https://holiday-host-crm.holidayhost07.workers.dev';
Deno.serve(async request=>{
 const reply=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
 try{
  if(request.method!=='POST')return reply({error:'Method not allowed.'},405);
  const url=Deno.env.get('SUPABASE_URL')!,key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const authorization=request.headers.get('Authorization')||'';
  if(!authorization.startsWith('Bearer '))return reply({error:'Please sign in.'},401);
  const who=await fetch(url+'/auth/v1/user',{headers:{apikey:key,Authorization:authorization}});
  if(!who.ok)return reply({error:'Please sign in again.'},401);
  const user=await who.json();
  async function admin(path:string,method='GET',body?:unknown,prefer='return=representation'){
   const r=await fetch(url+path,{method,headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json',Prefer:prefer},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(20000)});
   let data;try{data=await r.json()}catch{data=null}return {ok:r.ok,status:r.status,data};
  }
  const membership=await admin('/rest/v1/crm_memberships?user_id=eq.'+encodeURIComponent(user.id)+'&select=*');
  const owner=membership.data?.[0];if(!membership.ok||owner?.role!=='owner'||owner.active!==true)return reply({error:'Only the active owner can manage employees.'},403);
  if(Number(request.headers.get('content-length')||0)>12000)return reply({error:'This request is too large.'},413);
  const raw=await request.text();if(new TextEncoder().encode(raw).length>12000)return reply({error:'This request is too large.'},413);
  let input;try{input=JSON.parse(raw)}catch{return reply({error:'Invalid request.'},400)}
  const fields='user_id,team_id,role,email,display_name,active,permissions,created_at,invited_at';
  async function audit(action:string,target:string){const r=await admin('/rest/v1/crm_activity','POST',{team_id:owner.team_id,data:{action,recordType:'employees',recordId:target,actor:user.id}},'return=minimal');if(!r.ok)throw Error('The access change completed, but its audit entry could not be saved. Refresh before retrying.');}
  if(input.action==='list'){
   const r=await admin('/rest/v1/crm_memberships?team_id=eq.'+owner.team_id+'&select='+fields+'&order=created_at.asc');
   if(!r.ok)throw Error('The employee list could not be loaded.');return reply({members:r.data});
  }
  if(input.action==='update'){
   if(!/^[0-9a-f-]{36}$/i.test(input.userId||''))return reply({error:'Choose an employee.'},400);
   const target=await admin('/rest/v1/crm_memberships?user_id=eq.'+input.userId+'&team_id=eq.'+owner.team_id+'&select=*');
   if(!target.data?.length)return reply({error:'Employee not found.'},404);
   if(target.data[0].role==='owner'||input.userId===user.id)return reply({error:'Owner access cannot be changed here.'},403);
   let changes;try{changes=validateEmployee(input)}catch(e){return reply({error:(e as Error).message},400)}
   const r=await admin('/rest/v1/crm_memberships?user_id=eq.'+input.userId+'&team_id=eq.'+owner.team_id+'&role=eq.staff','PATCH',changes);
   if(!r.ok||!r.data?.length)throw Error('Employee access could not be updated.');await audit(changes.active?'Updated employee access':'Suspended employee',input.userId);return reply({ok:true});
  }
  if(input.action==='invite'){
   let changes;try{changes=validateEmployee({...input,active:true})}catch(e){return reply({error:(e as Error).message},400)}
   const email=input.email.trim().toLowerCase();
   const members=await admin('/rest/v1/crm_memberships?email=ilike.'+encodeURIComponent(email)+'&select=user_id,team_id');
   if(!members.ok)throw Error('Employee access could not be checked.');if(members.data?.length)return reply({error:'This email already has CRM access. Edit the existing employee instead.'},409);
   // Resolve an already-registered account without ever exposing the Auth list.
   let account;for(let page=1;page<=10;page++){
    const r=await admin('/auth/v1/admin/users?page='+page+'&per_page=100');if(!r.ok)throw Error('The invitation service could not be reached.');
    const users=r.data?.users||[];account=users.find((u:{email:string})=>u.email?.toLowerCase()===email);if(account||users.length<100)break;
   }
   let emailSent=false,invitationUrl='';
   if(!account){const invited=input.delivery==='email'?await admin('/auth/v1/invite?redirect_to='+encodeURIComponent(origin+'/?auth=invite'),'POST',{email,data:{display_name:changes.display_name}}):await admin('/auth/v1/admin/generate_link','POST',{type:'invite',email,data:{display_name:changes.display_name},redirect_to:origin+'/?auth=invite'});
    if(!invited.ok)return reply({error:invited.status===429?'The invitation email limit has been reached. Wait before trying again.':'The invitation email could not be sent. Check Auth email settings and try again.'},invited.status===429?429:502);
    account=invited.data?.user||invited.data;emailSent=input.delivery==='email';invitationUrl=invited.data?.properties?.action_link||invited.data?.action_link||'';
   }
   if(!account?.id)throw Error('No employee account was returned.');
   const existing=await admin('/rest/v1/crm_memberships?user_id=eq.'+account.id+'&select=user_id');if(!existing.ok||existing.data?.length)return reply({error:'This account already has membership. Refresh the employee list.'},409);
   const added=await admin('/rest/v1/crm_memberships','POST',{user_id:account.id,team_id:owner.team_id,role:'staff',email,...changes,invited_at:new Date().toISOString()});
   if(!added.ok)throw Error('The account was invited, but access could not be saved. Retry with the same email; no access is granted until membership is saved.');
   await audit('Invited employee',account.id);
   return reply({ok:true,emailSent,invitationUrl,message:invitationUrl?'Private invitation link created. Send it only to this employee.':emailSent?'Invitation sent. The employee chooses their own password.':'Access added for the existing account. They can sign in with their password or use Forgot password.'});
  }
  return reply({error:'Choose a supported employee action.'},400);
 }catch(error){return reply({error:(error as Error).message||'Employee management is temporarily unavailable.'},502)}
});
