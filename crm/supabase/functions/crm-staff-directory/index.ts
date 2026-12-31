// Read-only assignment directory. No member emails, IDs, or access settings are returned.
const modules=['enquiries','tasks','bookings','operations'];
Deno.serve(async (request:Request)=>{
 const reply=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
 try{
  if(request.method!=='GET')return reply({error:'Method not allowed.'},405);
  const url=Deno.env.get('SUPABASE_URL'),key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),authorization=request.headers.get('Authorization')||'';
  if(!url||!key)return reply({error:'Employee directory unavailable.'},503);
  if(!authorization.startsWith('Bearer '))return reply({error:'Sign in required.'},401);
  const userResponse=await fetch(url+'/auth/v1/user',{headers:{apikey:key,Authorization:authorization},signal:AbortSignal.timeout(10000)});
  if(!userResponse.ok)return reply({error:'Sign in required.'},401);
  const user=await userResponse.json();
  const read=async(path:string)=>{const r=await fetch(url+path,{headers:{apikey:key,Authorization:'Bearer '+key},signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error('Directory unavailable');return await r.json()};
  const membership=(await read('/rest/v1/crm_memberships?user_id=eq.'+encodeURIComponent(user.id)+'&active=eq.true&select=team_id,role,permissions'))[0];
  const allowed=(m:any,k:string)=>m.role==='owner'||m.role==='staff'&&(m.permissions==null||m.permissions[k]==='edit');
  if(!membership||!modules.some(k=>allowed(membership,k)))return reply({error:'Assignment access required.'},403);
  const members=await read('/rest/v1/crm_memberships?team_id=eq.'+encodeURIComponent(membership.team_id)+'&active=eq.true&select=display_name,role,permissions&order=display_name.asc');
  return reply({members:members.flatMap((m:any)=>{const name=m.role==='owner'?'Owner':String(m.display_name||'').trim();const assignable=modules.filter(k=>allowed(m,k)&&allowed(membership,k));return name&&assignable.length?[{name,modules:assignable}]:[]})});
 }catch{return reply({error:'Employee directory unavailable.'},502)}
});
