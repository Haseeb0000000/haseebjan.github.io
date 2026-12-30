import {renderPortal} from './portal-view.mjs';
const root=document.querySelector('#portal-content');
const token=location.hash.slice(1);
history.replaceState(null,'',location.pathname);
try{
 if(!/^[a-f0-9]{64}$/.test(token))throw Error('Open the full private travel link sent by The Holiday Host.');
 const r=await fetch('/api/customer-portal/view',{method:'POST',headers:{'x-portal-token':token},credentials:'omit',cache:'no-store'});
 const data=await r.json();if(!r.ok)throw Error(data.error||'Your travel plan is unavailable.');
 root.innerHTML=renderPortal(data.snapshot,{printable:true});
 const notice=document.createElement('p');notice.className='portal-foot';notice.textContent=(data.sharedAt?'Shared '+new Date(data.sharedAt).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'long'}):'Shared snapshot')+' · Link expires '+new Date(data.expiresAt).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'long'})+' · Contact The Holiday Host for changes.';root.append(notice);
 const print=document.createElement('button');print.type='button';print.className='portal-print portal-print-all';print.textContent='Print / save full travel plan';root.prepend(print);
 print.addEventListener('click',()=>window.print());
 root.addEventListener('click',event=>{
  const button=event.target.closest('[data-print-voucher]');if(!button)return;
  const voucher=button.closest('.portal-voucher');if(!voucher)return;
  root.classList.add('portal-print-single');voucher.classList.add('portal-selected-voucher');
  try{window.print();}finally{root.classList.remove('portal-print-single');voucher.classList.remove('portal-selected-voucher');}
 });
}catch(e){root.textContent=e.message;}
