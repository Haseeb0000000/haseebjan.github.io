import {renderPortal} from './portal-view.mjs';
const root=document.querySelector('#portal-content');
const token=location.hash.slice(1);
history.replaceState(null,'',location.pathname);
try{
 if(!/^[a-f0-9]{64}$/.test(token))throw Error('Open the full private travel link sent by The Holiday Host.');
 const r=await fetch('/api/customer-portal/view',{method:'POST',headers:{'x-portal-token':token},credentials:'omit',cache:'no-store'});
 const data=await r.json();if(!r.ok)throw Error(data.error||'Your travel plan is unavailable.');
 root.innerHTML=renderPortal(data.snapshot);
 const notice=document.createElement('p');notice.className='portal-foot';notice.textContent='Shared snapshot · Link expires '+new Date(data.expiresAt).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'long'});root.append(notice);
}catch(e){root.textContent=e.message;}
