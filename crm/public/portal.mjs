import {renderPortal} from './portal-view.mjs';
const root=document.querySelector('#portal-content');
const token=location.hash.slice(1);
history.replaceState(null,'',location.pathname);
try{
 if(!/^[a-f0-9]{64}$/.test(token))throw Error('Open the full private travel link sent by The Holiday Host.');
 const r=await fetch('/api/customer-portal/view',{method:'POST',headers:{'x-portal-token':token},credentials:'omit',cache:'no-store'});
 const data=await r.json();if(!r.ok)throw Error(data.error||'Your travel plan is unavailable.');
 root.innerHTML=renderPortal(data.snapshot,{printable:true,acceptOptions:data.acceptOptions,accepted:data.accepted});
 const notice=document.createElement('p');notice.className='portal-foot';notice.textContent=(data.sharedAt?'Shared '+new Date(data.sharedAt).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'long'}):'Shared snapshot')+' · Link expires '+new Date(data.expiresAt).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'long'})+' · Contact The Holiday Host for changes.';root.append(notice);
 const print=document.createElement('button');print.type='button';print.className='portal-print portal-print-all';print.textContent='Print / save full travel plan';root.prepend(print);
 print.addEventListener('click',()=>window.print());
 root.addEventListener('click',async event=>{
  const accept=event.target.closest('[data-accept-quote]');
  if(accept){const choice=Number(accept.dataset.acceptQuote),quote=data.snapshot.quotes[choice];if(!window.confirm('Accept '+quote.title+' as your preferred package? This records your selection; booking and availability must still be confirmed by The Holiday Host. No payment will be taken.'))return;accept.disabled=true;try{const response=await fetch('/api/customer-portal/accept',{method:'POST',headers:{'x-portal-token':token,'Content-Type':'application/json'},credentials:'omit',body:JSON.stringify({choice,confirmed:true})});const result=await response.json();if(!response.ok)throw Error(result.error);for(const button of root.querySelectorAll('[data-accept-quote]')){if(button===accept){button.insertAdjacentText('afterend','Selection received. We will confirm your booking.');}button.remove();}}catch(err){accept.disabled=false;window.alert(err.message||'Unable to record selection.');}return;}
  const button=event.target.closest('[data-print-voucher]');if(!button)return;
  const voucher=button.closest('.portal-voucher');if(!voucher)return;
  root.classList.add('portal-print-single');voucher.classList.add('portal-selected-voucher');
  try{window.print();}finally{root.classList.remove('portal-print-single');voucher.classList.remove('portal-selected-voucher');}
 });
}catch(e){root.textContent=e.message;}
