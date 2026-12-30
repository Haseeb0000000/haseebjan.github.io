// Existing credited website assets. No external photo request or private data leaves the CRM.
export const photos=[
 {key:'dal',label:'Dal Lake, Srinagar',title:'Dal lake and shikara boats.jpg',author:'Amolmore8999',license:'CC0',licenseUrl:'https://creativecommons.org/publicdomain/zero/1.0/',source:'https://commons.wikimedia.org/wiki/File:Dal_lake_and_shikara_boats.jpg',match:/\b(srinagar|dal lake)\b/i},
 {key:'gulmarg',label:'Gulmarg in winter',title:'Snow at Gulmarg, Kashmir.jpg',author:'Ask6626',license:'CC BY-SA 4.0',licenseUrl:'https://creativecommons.org/licenses/by-sa/4.0/',source:'https://commons.wikimedia.org/wiki/File:Snow_at_Gulmarg,_Kashmir.jpg',match:/\bgulmarg\b/i},
 {key:'gurez-landscape',label:'Gurez Valley',title:'Gurez Valley 04.jpg',author:'Journo Mohsin',license:'CC BY-SA 4.0',licenseUrl:'https://creativecommons.org/licenses/by-sa/4.0/',source:'https://commons.wikimedia.org/wiki/File:Gurez_Valley_04.jpg',match:/\bgurez\b|\bdawar\b/i},
 {key:'nubra',label:'Nubra Valley, Ladakh',title:'5 Nubra valley.jpg',author:'Addy6697',license:'CC BY-SA 4.0',licenseUrl:'https://creativecommons.org/licenses/by-sa/4.0/',source:'https://commons.wikimedia.org/wiki/File:5_Nubra_valley.jpg',match:/\bnubra\b|\bdiskit\b/i},
 {key:'bhaderwah',label:'Bhaderwah, Jammu',title:'Bhadarwah (crop).jpg',author:'KaranKapoor1314',license:'CC BY-SA 4.0',licenseUrl:'https://creativecommons.org/licenses/by-sa/4.0/',source:'https://commons.wikimedia.org/wiki/File:Bhadarwah_(crop).jpg',match:/\bbha[de]?[de]arwah\b|\bbhaderwah\b|\bbhadarwah\b/i},
 {key:'tulian',label:'Tulian Lake near Pahalgam',title:'Tulian Lake.jpg',author:'Raqueeb Mir',license:'CC BY-SA 3.0',licenseUrl:'https://creativecommons.org/licenses/by-sa/3.0/',source:'https://commons.wikimedia.org/wiki/File:Tulian_Lake.jpg',match:/\btulian\b/i}
];
export function photoForPlace(place){const matches=photos.filter(p=>p.match.test(String(place||'')));return matches.length===1?matches[0]:null;}
export function coverForJourney(destination,days=[]){
 const exact=photoForPlace(destination);if(exact)return exact;
 const day=days.map(x=>photoForPlace(x.place)).find(Boolean);if(day)return day;
 const region=String(destination||'').trim().toLowerCase();return ({kashmir:photos[0],ladakh:photos[3],jammu:photos[4]})[region]||null;
}
export function photoFigure(photo,{cover=false}={}){
 if(!photo||!photos.includes(photo))return '';
 return `<figure class="document-photo ${cover?'document-cover-photo':'document-day-photo'}" data-photo-key="${photo.key}"><img src="assets/destinations/${photo.key}-640.jpg" alt="${photo.label}" loading="eager" decoding="async"><figcaption>${photo.label} · Destination inspiration, not a confirmed service. <a href="${photo.source}">${photo.title}</a> by ${photo.author} · <a href="${photo.licenseUrl}">${photo.license}</a> · Resized/recompressed; cover may be cropped.</figcaption></figure>`;
}
