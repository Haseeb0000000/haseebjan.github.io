import {canAccess} from './access.mjs';
import {confirmAction,requestText} from './premium-messages.mjs';
import {voucherReadiness,checklistKey} from './operations-domain.mjs';
import {renderPortal} from './portal-view.mjs';
export function createPortalAdmin({data,api,demo,user,escape:e,header,toast}){
 const owner=()=>user()?.role==='owner';
 const render=()=>header('Customer portal','Manage private customer sharing links for approved trip records.')+
 '<div class="portal-admin-panel" id="portal-admin"><label>Customer / lead<select id="portal-lead"><option value="">Choose a lead</option>'+data().enquiries.map(r=>'<option value="'+e(r.id)+'">'+e(r.name)+' · '+e(r.destination)+'</option>').join('')+'</select></label><div id="portal-controls"><p>Choose a lead to see shareable records.</p></div></div>';
 const $=s=>document.querySelector(s);
 const call=(id,action,input={})=>api('customer-portal/'+id+'/'+action,{method:'POST',body:JSON.stringify(input)});
 const time=t=>new Date(t).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'});
 async function changeLead(preferredBooking=''){
  const id=$('#portal-lead')?.value,root=$('#portal-controls');if(!root)return;
  if(!id){root.innerHTML='<p>Choose a lead to see shareable records.</p>';return;}
  if(demo()){root.textContent='Private links are available only in the live business workspace.';return;}
  root.textContent='Checking link status…';
  try{
   const status=await call(id,'status');if($('#portal-lead')?.value!==id||!root.isConnected)return;
   const d=data(),it=(canAccess(user(),'itineraries',true)?d.documents:[]).filter(r=>r.enquiryId===id&&r.recordType==='travel-itinerary'&&r.reviewStatus==='Ready to share'),q=(canAccess(user(),'quotes',true)?d.quotes:[]).filter(r=>r.enquiryId===id&&['Sent','Accepted'].includes(r.status)),b=(owner()?d.bookings:[]).filter(r=>r.enquiryId===id&&['Confirmed','Travelling','Completed'].includes(r.status));
   const options=(rows,label)=>'<option value="">Do not share</option>'+rows.map(r=>'<option value="'+e(r.id)+'">'+e(label(r))+'</option>').join('');
   root.innerHTML='<p><strong>Link status:</strong> '+e(status.state)+(status.state==='active'?' · expires '+e(time(status.expiresAt)):'')+'</p>'+ (owner()?'<label><input type="checkbox" id="portal-staff-grant" '+(status.staffEnabled?'checked':'')+'> Allow eligible employees to share approved itineraries and quotations for this customer</label><p class="fine">Employees need lead edit and document-type edit access. Bookings, payment totals and owner-created links remain owner-only.</p>':'')+(status.responses?.length?'<section><h3>Customer quotation responses</h3>'+status.responses.map(r=>'<p><strong>'+e(r.quote.title)+'</strong> · '+e(r.quote.reference||'')+' / v'+e(r.quote.revision||1)+' · '+e('INR '+r.quote.total)+' · selected '+e(time(r.acceptedAt))+'<br><span class="fine">Check the current quote version and availability before confirming a booking.</span></p>').join('')+'</section>':'')+(status.state==='active'&&status.canReplace?'<button type="button" class="secondary" id="portal-revoke">Revoke active link</button>':'')+'<div class="portal-admin-grid"><div><label>Itinerary<select id="portal-itinerary">'+options(it,r=>r.title)+'</select></label>'+(!it.length?'<p class="fine">Mark an itinerary Ready to share first.</p>':'')+'<label>Booking<select id="portal-booking">'+options(b,r=>r.status+' · '+(r.start||'Flexible'))+'</select></label><label><input type="checkbox" id="portal-payments" disabled>Include payment totals (optional)</label><fieldset id="portal-voucher-box" class="portal-voucher-select"><legend>Confirmed guest vouchers</legend><p class="fine">Choose a confirmed booking first.</p></fieldset></div><div><p><strong>Quote options (up to three)</strong></p>'+(q.length?q.map(r=>'<label><input type="checkbox" name="portal-quote" value="'+e(r.id)+'">'+e(r.title)+' · '+e(r.status)+'</label>').join(''):'<p class="fine">Only sent or accepted quotes can be shared.</p>')+'<label>Link expires in<select id="portal-days"><option value="7">7 days</option><option value="14">14 days</option><option value="30">30 days</option></select></label></div></div><button type="button" class="primary" id="portal-preview">Preview customer view</button><div id="portal-review"></div>';
   $('#portal-staff-grant')?.addEventListener('change',async event=>{event.stopPropagation();const checkbox=event.target,enabled=checkbox.checked;checkbox.disabled=true;try{await call(id,'grant',{enabled});toast(enabled?'Staff sharing approved for this lead.':'New staff sharing disabled. Revoke any existing link separately if needed.');}catch(err){checkbox.checked=!enabled;toast(err.message);}finally{checkbox.disabled=false;}});
   if(!owner()){for(const control of [$('#portal-booking'),$('#portal-payments')])control.disabled=true;$('#portal-voucher-box').hidden=true;}
   const updateVouchers=()=>{
    const selected=b.find(x=>x.id===$('#portal-booking').value),box=$('#portal-voucher-box');
    if(!selected){box.innerHTML='<legend>Confirmed guest vouchers</legend><p class="fine">Choose a confirmed booking first.</p>';return;}
    const rows=d.operations.filter(r=>r.bookingId===selected.id&&!checklistKey(r)),lead=d.enquiries.find(x=>x.id===id);
    const ready=rows.filter(r=>voucherReadiness(r,selected,lead).ready);
    const pending=rows.length-ready.length;
    box.innerHTML='<legend>Confirmed guest vouchers</legend>'+(ready.length?'<p class="fine">Select up to 20 vouchers. Driver contact and guest instructions will be visible to the link holder.</p>'+ready.map(r=>'<label><input type="checkbox" name="portal-voucher" value="'+e(r.id)+'">'+e(r.title||r.kind)+' · '+e(r.serviceDate)+'</label>').join(''):'<p class="fine">No complete confirmed vouchers for this booking yet.</p>')+(pending?'<p class="fine">'+pending+' incomplete or unconfirmed arrangement(s) excluded. Finish them in Trip operations.</p>':'');
   };
   if(preferredBooking&&b.some(x=>x.id===preferredBooking)){$('#portal-booking').value=preferredBooking;$('#portal-payments').disabled=false;updateVouchers();}
   const getInput=()=>({itineraryId:$('#portal-itinerary').value,quoteIds:[...root.querySelectorAll('input[name="portal-quote"]:checked')].map(x=>x.value),bookingId:$('#portal-booking').value,voucherIds:[...root.querySelectorAll('input[name="portal-voucher"]:checked')].map(x=>x.value),includePayments:$('#portal-payments').checked,days:Number($('#portal-days').value)});
   const review=$('#portal-review');
   let generation=0;
   root.onchange=event=>{if(event.target.id==='portal-booking'){const p=$('#portal-payments');p.disabled=!event.target.value;if(p.disabled)p.checked=false;updateVouchers();}generation++;review.replaceChildren();};
   $('#portal-revoke')?.addEventListener('click',async()=>{if(!await confirmAction('Revoke this link immediately?'))return;try{await call(id,'revoke');toast('Link revoked.');await changeLead();}catch(err){toast(err.message);}});
   $('#portal-preview').addEventListener('click',async event=>{
    const button=event.currentTarget,g=++generation;button.disabled=true;review.textContent='Preparing preview…';
    try{
     const input=getInput(),result=await call(id,'preview',input);if(g!==generation||!root.isConnected||$('#portal-lead')?.value!==id)return;
     review.innerHTML='<p><strong>Review everything below before sharing.</strong> Free-text travel fields may contain details entered by staff. Anyone holding the link can see this exact snapshot until it expires or is revoked.</p>'+renderPortal(result.snapshot)+(result.active?'<label><input type="checkbox" id="portal-replace">Revoke the previous link and replace it</label>':'')+'<button type="button" class="primary" id="portal-create">Approve & create private link</button>';
     // Confirmation checkbox is not a record selection and must not invalidate the preview.
     const replace=$('#portal-replace');replace?.addEventListener('change',event=>event.stopPropagation());
     $('#portal-create').addEventListener('click',async event=>{
      const create=event.currentTarget;if(result.active&&!replace.checked){toast('Confirm replacing the active link.');return;}create.disabled=true;const controls=[...root.querySelectorAll('select,input,#portal-preview,#portal-revoke')];const previous=controls.map(x=>x.disabled);controls.forEach(x=>x.disabled=true);
      try{
       const created=await call(id,'create',{...input,fingerprint:result.fingerprint,replace:!!replace?.checked});if(!root.isConnected||$('#portal-lead')?.value!==id)return;
       review.innerHTML='<p><strong>Private link created.</strong> Expires '+e(time(created.expiresAt))+'. Copy it now and share only with this customer. It will not be sent automatically.</p><label>Private customer link<input readonly id="portal-link" value="'+e(created.url)+'"></label><button class="primary" type="button" id="portal-copy">Copy private link</button><button class="secondary" type="button" id="portal-copy-message">Copy guest message</button><button class="secondary" type="button" id="portal-done">Done</button>';
       root.querySelectorAll('select,input:not(#portal-link),#portal-preview,#portal-revoke').forEach(x=>x.disabled=true);
       $('#portal-copy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText($('#portal-link').value);toast('Private link copied.');}catch{$('#portal-link').select();toast('Select and copy the private link.');}});
       $('#portal-copy-message').addEventListener('click',async()=>{const message='Hello! Your private Holiday Host travel plan is ready. Open '+$('#portal-link').value+' to view the details we have shared. Keep this link private; it expires '+time(created.expiresAt)+'. Please contact us if your arrangements change. — The Holiday Host';try{await navigator.clipboard.writeText(message);toast('Guest message copied. Review and send manually.');}catch{toast('Copy the private link manually instead.');}});
       $('#portal-done').addEventListener('click',()=>changeLead());
      }catch(err){toast(err.message);create.disabled=false;controls.forEach((x,n)=>x.disabled=previous[n]);}
     });
    }catch(err){if(g===generation)review.textContent=err.message;}finally{button.disabled=false;}
   });
  }catch(err){if(root.isConnected)root.textContent=err.message;}
 }
 document.addEventListener('change',event=>{if(event.target.id==='portal-lead')changeLead();});
 return {render,open(leadId,bookingId){const select=$('#portal-lead');if(select&&[...select.options].some(x=>x.value===leadId)){select.value=leadId;changeLead(bookingId);}}};
}
