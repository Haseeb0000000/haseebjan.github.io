export function applyWinterPromotion(promo,trips){
 const active=promo.enabled&&Number(promo.discount)>0&&(!promo.endDate||Date.now()<=new Date(promo.endDate+'T23:59:59+05:30').getTime());
 if(!active)return;
 for(const t of trips)if(t.tags?.includes('Winter')&&t.price>Number(promo.discount)){t.regularPrice=t.price;t.price-=Number(promo.discount);}
}
export function decorateWinterPage(html,options){
 if(html.includes('name="robots" content="noindex'))return html;
 const {file,trips,promo}=options;
 const auto=file==='index.html'||trips.some(t=>t.slug+'.html'===file&&t.regularPrice);
 const promoImage=['winter-gulmarg-view','winter-gulmarg-road','gulmarg','aru-winter','dal-dusk'].find(key=>{const source=options.img(key).match(/src="([^"]+)"/)?.[1];return source&&!html.includes('src="'+source+'"');});
 return html.replace('<header class="header">',winterPromotion({...options,auto,promoImage})+'<header class="header">');
}
export function winterPromotion({promo,trips,img,esc,config,auto=false,promoImage}){
 const eligible=trips.filter(t=>t.regularPrice);if(!eligible.length)return '';
 const money=n=>'₹'+n.toLocaleString('en-IN');
 const message=`Hello The Holiday Host, I would like the winter offer${promo.code?' '+promo.code:''}: ${money(Number(promo.discount))} off per person. Please help me choose my trip and dates.`;
 return `<div class="winter-promo-strip" data-winter-promo><div class="wrap"><span class="winter-promo-kicker">✳ Winter special</span><span><strong>${money(Number(promo.discount))} off per person</strong> <span class="winter-promo-extra">on all winter tours</span></span><button type="button" data-open-winter-promo>Explore the offer <span aria-hidden="true">↗</span></button></div></div><dialog id="winter-promo-dialog" class="winter-promo-dialog" aria-labelledby="winter-promo-title" data-auto-promo="${auto&&promo.autoPopup?'true':'false'}" data-promo-until="${esc(promo.endDate||'')}"><button type="button" class="winter-promo-close" data-close-winter-promo aria-label="Close winter offer">×</button><div class="winter-promo-art">${promoImage?img(promoImage,'',false):''}<span>Season of snow</span></div><div class="winter-promo-content"><span class="eyebrow">Kashmir winter escapes</span><h2 id="winter-promo-title">${esc(promo.title)}</h2><p>${esc(promo.description)}</p><div class="winter-promo-saving"><strong>Save ${money(Number(promo.discount))}</strong><span>per person · all winter tours</span></div><details class="winter-promo-options"><summary>Compare all ${eligible.length} winter tours</summary><div class="winter-promo-trips">${eligible.map(t=>`<a href="${t.slug}.html#dates"><span>${esc(t.name)}</span><span><del>${money(t.regularPrice)}</del><strong>${money(t.price)}</strong></span></a>`).join('')}</div></details><p class="winter-promo-price-note">Estimated prices per person. Choose your dates and we’ll confirm your package.</p>${promo.code?`<div class="winter-promo-code"><div><small>Offer reference</small><strong data-winter-code>${esc(promo.code)}</strong></div><button type="button" data-copy-winter-code>Copy code</button><span class="sr-only" data-winter-copy-status role="status"></span></div>`:''}<a class="button" href="${config.whatsapp?'https://wa.me/'+config.whatsapp+'?text='+encodeURIComponent(message):'winter-trips.html'}">Plan my winter escape ↗</a><p class="winter-promo-price-note">The saving is already included in displayed winter prices. Mention this code when you contact us.</p><button class="winter-promo-later" type="button" data-close-winter-promo>Maybe later</button></div></dialog>`;
}
