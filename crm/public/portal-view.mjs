import {money} from './domain.mjs';
const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=v=>v?e(v):'Flexible';
const detail=(label,value)=>value?'<dt>'+e(label)+'</dt><dd>'+e(value)+'</dd>':'';
export function renderPortal(s){
 const i=s.itinerary,b=s.booking,p=s.payments;
 return `<div class="portal-display"><div class="portal-hero"><p>YOUR PRIVATE TRAVEL PLAN</p><h2>${e(s.trip.destination||s.trip.trip||'Your holiday')}</h2><div>${date(s.trip.start)} · ${e(s.travellers)} travellers</div></div>
 ${i?'<section class="portal-card"><h3>'+e(i.title)+'</h3><p>'+e(i.summary)+'</p><ol class="portal-days">'+i.days.map((d,n)=>'<li><small>DAY '+(n+1)+'</small><h4>'+e(d.title)+'</h4><p>'+e(d.description)+'</p><dl>'+detail('Destination',d.place)+detail('Stay',d.stay)+detail('Meals',d.meals)+detail('Transport',d.transport)+'</dl></li>').join('')+'</ol><dl>'+detail('Inclusions',i.inclusions)+detail('Exclusions',i.exclusions)+'</dl></section>':''}
 ${s.quotes.length?'<section class="portal-card"><h3>Your package options</h3><div class="portal-options">'+s.quotes.map(q=>'<article><small>'+e(q.packageTier||q.status)+'</small><h4>'+e(q.title)+'</h4><strong>'+money(q.total)+'</strong><dl>'+detail('Status',q.status)+detail('Valid until',q.validUntil)+detail('Hotels',q.hotelOption)+detail('Room',q.roomOption)+detail('Meals',q.mealOption)+detail('Transport',q.transportOption)+detail('Extras',q.extrasOption)+'</dl></article>').join('')+'</div></section>':''}
 ${b?'<section class="portal-card"><h3>Booking details</h3><dl>'+detail('Status',b.status)+detail('Arrival',b.start)+detail('Departure',b.end)+'</dl></section>':''}
 ${p?'<section class="portal-card"><h3>Payment overview</h3><dl>'+detail('Package total',money(p.total))+detail('Net payments recorded',money(p.received))+detail('Outstanding balance',money(p.balance))+'</dl><p>Payment records reflect the date this plan was shared. Contact us for the latest balance.</p></section>':''}
 <p class="portal-foot">The Holiday Host · Srinagar, Kashmir · care@theholidayhost.in</p></div>`;
}
