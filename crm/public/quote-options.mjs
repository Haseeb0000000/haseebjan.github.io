import {money,quoteTotals} from './domain.mjs';
import {coverForJourney,photoFigure} from './document-media.mjs';
export const tiers=['Standard','Deluxe','Luxury'];
export const optionFields=[['hotelOption','Hotel / property category'],['roomOption','Room / sharing'],['mealOption','Meals'],['transportOption','Transport'],['extrasOption','Additional services']];
export function compareQuotes(rows,leadId,ids){
 const nonempty=ids.filter(Boolean);
 if(nonempty.length<2||nonempty.length>3||new Set(nonempty).size!==nonempty.length)throw Error('Choose two or three different package options.');
 const chosen=nonempty.map(id=>rows.find(q=>q.id===id));
 if(chosen.some(q=>!q||q.enquiryId!==leadId||q.status==='Declined'||!tiers.includes(q.packageTier)))throw Error('Choose active quotations for the same traveller with a package tier.');
 if(new Set(chosen.map(q=>q.packageTier)).size!==chosen.length)throw Error('Choose different package tiers.');
 return chosen.sort((a,b)=>tiers.indexOf(a.packageTier)-tiers.indexOf(b.packageTier)).map(q=>({...q,totals:quoteTotals(q)}));
}
export function createQuoteOptions(ctx){
 const e=ctx.escape, data=ctx.data;
 function open(leadId=''){
  const leads=data().enquiries;
  if(!leads.length){ctx.toast('Create a lead first.');return;}
  leadId=leadId||leads[0].id;
  const available=data().quotes.filter(q=>q.enquiryId===leadId&&q.status!=='Declined'&&tiers.includes(q.packageTier));
  ctx.dialog(`<div class="dialog-heading"><div><h2>Compare package options</h2><p>Choose up to three independently priced quotations for one traveller.</p></div><button class="icon-button" data-action="close" aria-label="Close">×</button></div><label>Traveller<select id="comparison-lead">${leads.map(l=>`<option value="${e(l.id)}" ${l.id===leadId?'selected':''}>${e(l.name)} · ${e(l.destination)}</option>`).join('')}</select></label><div class="form-grid">${tiers.map(t=>`<label>${t}<select data-tier-option="${t}"><option value="">No option</option>${available.filter(q=>q.packageTier===t).map((q,i)=>`<option value="${e(q.id)}" ${i===0?'selected':''}>${e(q.title)} · ${money(quoteTotals(q).total)} · ${e(q.status)}</option>`).join('')}</select></label>`).join('')}</div><p class="fine">If an option is missing, create or duplicate a quotation and assign it a tier. This comparison never changes quote status or creates a booking.</p><p id="comparison-error" class="error" role="alert"></p><button class="primary" data-quote-options="preview">Preview comparison / PDF</button>`);
 }
 function preview(){
  const leadId=document.querySelector('#comparison-lead').value,l=data().enquiries.find(x=>x.id===leadId);
  const choices=compareQuotes(data().quotes,leadId,[...document.querySelectorAll('[data-tier-option]')].map(el=>el.value));
  const allFinal=choices.every(q=>['Sent','Accepted'].includes(q.status));
  ctx.dialog(`<article class="quote-document comparison-document" data-document-style="photo"><label class="no-print document-style-picker">PDF design<select data-document-theme><option value="photo">Photo journey</option><option value="alpine">Alpine editorial</option><option value="compact">Compact</option></select></label><div class="itinerary-document-brand"><img src="assets/logo.png" alt="" width="42" height="42"><div><strong>The Holiday Host</strong><small>CHOOSE YOUR JOURNEY</small></div></div><div class="dialog-heading"><div><p class="eyebrow">${ctx.demo()?'SAMPLE COMPARISON':allFinal?'PACKAGE COMPARISON':'DRAFT COMPARISON'}</p><h2>Travel options for ${e(l?.name||'Traveller')}</h2><p>${e(l?.destination)} · ${l?.travellers||''} travellers · ${ctx.date(l?.start)}</p></div><button class="icon-button no-print" data-action="close" aria-label="Close">×</button></div>${photoFigure(coverForJourney(l?.destination),{cover:true})}<p class="fine">Prices are for the entire booking. Each option is a separate quotation with its own terms, validity and status. Confirm the selected option with The Holiday Host before booking.</p>${!allFinal?'<p class="error">DRAFT — one or more options have not been sent. Review before sharing.</p>':''}<div class="comparison-grid" data-count="${choices.length}">${choices.map(q=>`<section class="comparison-option"><header><p class="eyebrow">${e(q.packageTier)} · ${e(q.status)}</p><h3>${e(q.title)}</h3><strong class="quote-total">${money(q.totals.total)}</strong><small>Entire booking · ${e(q.id.slice(-8).toUpperCase())}${q.validUntil?' · Valid until '+ctx.date(q.validUntil):''}</small></header><dl>${optionFields.map(([k,label])=>`<div><dt>${label}</dt><dd class="preserve">${e(q[k]||'To confirm')}</dd></div>`).join('')}</dl><h4>Package items</h4><ul>${q.items.map(i=>`<li>${e(i.label)}</li>`).join('')}</ul><p class="fine">Entered tax: ${money(q.totals.tax)} · Discount: ${money(q.totals.discount)}</p><h4>Terms</h4><p class="preserve">${e(q.notes||'To confirm')}</p></section>`).join('')}</div><footer><strong>The Holiday Host</strong><p>+91 9186384709 · care@theholidayhost.in</p></footer><div class="actions-wrap no-print"><button class="primary" data-action="print">Print / save PDF</button><button class="secondary" data-quote-options="open" data-lead="${e(leadId)}">Choose other options</button></div></article>`);
  document.querySelector('#editor').classList.add('studio-dialog');
 }
 document.addEventListener('change',event=>{if(event.target.id==='comparison-lead')open(event.target.value)});
 document.addEventListener('click',event=>{const b=event.target.closest('[data-quote-options]');if(!b||!ctx.canView())return;try{if(b.dataset.quoteOptions==='open')open(b.dataset.lead);if(b.dataset.quoteOptions==='preview')preview()}catch(err){const out=document.querySelector('#comparison-error');if(out)out.textContent=err.message;else ctx.toast(err.message)}});
 return {open};
}
