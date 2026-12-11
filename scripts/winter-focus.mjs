import {winterHotels} from './winter-hotels.mjs';
import {readJson,validatePlain} from './content.mjs';
const winterSlugs=['kashmir-winter','kashmir-women','south-kashmir-winter','kashmir-honeymoon'];
export const isWinterTrip=t=>winterSlugs.includes(t.slug);

export function winterPlanning({esc},compact=false){
 const content=readJson('content/winter-planning.json');validatePlain(content,'Winter planning');
 const link=(interest,trip='')=>'contact.html?region=Kashmir&interest='+encodeURIComponent(interest)+(trip?'&trip='+encodeURIComponent(trip):'');
 const choices=compact?'':`<section class="trip-section" aria-labelledby="winter-your-people"><span class="eyebrow">Your people. Your pace.</span><h2 id="winter-your-people">A winter holiday that fits you.</h2><div class="info-grid">${content.offers.map(o=>`<article><h3>${esc(o.title)}</h3><p>${esc(o.description)}</p><ul class="tick-list">${o.points.map(p=>`<li>${esc(p)}</li>`).join('')}</ul><a class="button outline" href="${link(o.interest,o.trip)}">${esc(o.action)} ↗</a></article>`).join('')}</div></section>`;
 return choices+`<section class="trip-section" aria-labelledby="winter-comfort"><span class="eyebrow">The little things matter</span><h2 id="winter-comfort">${esc(content.title)}</h2><div class="info-grid">${content.details.map(d=>`<article><h3>${esc(d.title)}</h3><p>${esc(d.text)}</p></article>`).join('')}</div><details class="faq-item"><summary>${esc(content.heritageTitle)}</summary><div><p>${esc(content.heritageText)}</p><a class="text-link" href="kashmir-heritage-stay.html">Explore Srinagar heritage &amp; crafts ↗</a></div></details><div class="actions"><a class="button" href="${link('Winter holiday: please share stay options, room heating and a detailed quote')}">Discuss my winter holiday ↗</a><a class="text-link" href="reviews.html">Read guest experiences ↗</a></div></section>`;
}

export function winterGuide({esc}){
 const options=[
  ['kashmir-winter','Kashmir winter group tour','7 days · Srinagar, Gulmarg & Pahalgam','For friends and solo travellers who want a shared valley circuit.'],
  ['kashmir-women','Women-only Kashmir winter trip','6 days · two nights in Gulmarg','For women travelling solo or with friends who prefer a women-only format.'],
  ['south-kashmir-winter','Offbeat Kashmir winter tour','7 days · Kokernag, Achabal & Srinagar','For travellers who want southern-valley stays and heritage alongside a mountain outing.'],
  ['kashmir-honeymoon','Kashmir winter honeymoon package','7 days · private journey for two','For couples who want more time in Gulmarg and Pahalgam, with a Srinagar finish.'],
 ];
 const questions=[
  ['Which Kashmir winter package should I choose?','Choose the group tour for a shared Srinagar–Gulmarg–Pahalgam circuit, the women-only trip for a women-only format, the offbeat tour for southern Kashmir, or the private honeymoon for time as a couple.'],
  ['Can I travel in December, January or February?','Share your preferred month and arrival date. These itineraries are designed for winter planning; the team will check suitable stays, transport and the route for your dates.'],
  ['Will there be snow during my trip?','Snowfall varies by place and date. Gulmarg and the higher valley areas are part of the winter appeal, but no itinerary can promise fresh snowfall on a particular day.'],
  ['Are Gulmarg Gondola tickets and snow activities included?','Check the inclusion list on your chosen trip. Gondola phases, skiing, sledging and other snow activities are extra unless your written package specifically includes them.'],
  ['What should I check about my winter hotel?','Ask about room heating, hot water, room type and meals. Choose the stay and heating arrangement with the team before confirming your package.'],
  ['Can I request a family or private winter holiday?','Yes. Tell us the number of travellers, children’s ages, preferred dates and pace. We can discuss a private version of a suitable route and quote the arrangements you choose.'],
 ];
 return winterPlanning({esc})+winterHotels({esc})+`<section class="trip-section" aria-labelledby="winter-choice"><span class="eyebrow">Choose your winter</span><h2 id="winter-choice">Four ways to explore Kashmir.</h2><div class="info-grid">${options.map(([slug,title,route,text])=>`<article><h3><a href="${slug}.html">${esc(title)}</a></h3><p><strong>${esc(route)}</strong></p><p>${esc(text)}</p><a class="text-link" href="${slug}.html#itinerary">See the day-by-day itinerary ↗</a></article>`).join('')}</div></section><section class="trip-section" aria-labelledby="winter-planning"><span class="eyebrow">From our Srinagar base</span><h2 id="winter-planning">Plan the details that matter.</h2><p>Start with your arrival in Srinagar, then choose a group journey or a private holiday. Compare overnight stops, time in Gulmarg, meals and the activities you would like to add. Your final quote brings the selected stays, transport and total price together.</p><div class="actions"><a class="button" href="contact.html?interest=Kashmir%20winter%20holiday">Plan my Kashmir winter trip ↗</a><a class="text-link" href="departures.html?type=Winter">Explore winter travel dates ↗</a></div></section><section class="trip-section" aria-labelledby="winter-faq"><h2 id="winter-faq">Kashmir winter travel questions</h2>${questions.map(([q,a])=>`<details class="faq-item"><summary>${esc(q)}</summary><div><p>${esc(a)}</p></div></details>`).join('')}</section>`;
}

export function winterQuestions(t){
 if(!isWinterTrip(t))return [];
 const specific={
  'kashmir-winter':['What does the 7-day winter group tour cover?','The route combines Srinagar, a Gulmarg mountain day and time in Pahalgam. Read each itinerary day for the overnight base, meals and optional outings.'],
  'kashmir-women':['How is the women-only winter trip arranged?','This six-day route includes two Gulmarg nights, Pahalgam and Srinagar. Ask about the group departure, room-sharing choices and named trip support; a female trip leader can be requested and confirmed before booking.'],
  'south-kashmir-winter':['How is this different from the classic winter route?','This seven-day itinerary gives time to southern Kashmir around Kokernag and Achabal, alongside Srinagar heritage and a flexible Tangmarg or Gulmarg outing. It is designed for travellers who prefer a different valley circuit.'],
  'kashmir-honeymoon':['Is this a private Kashmir honeymoon package?','Yes, this itinerary is planned as a private journey for two, with two nights each in Gulmarg and Pahalgam and a Srinagar finish. Ask separately about room upgrades, decorations or a private dinner.'],
 };
 return [specific[t.slug],['What should I know about winter stays and snow activities?','Discuss room heating and hot water when selecting your stay. Gondola tickets, specialist snow activities and local vehicles are included only where listed in your final package. Fresh snowfall cannot be guaranteed.'],['Can I choose my winter travel dates?','Yes. Send your preferred December, January or February dates and arrival plans. Suggested departures are starting points for an availability enquiry, rather than confirmed seat reservations.']];
}
