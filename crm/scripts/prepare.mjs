import fs from 'node:fs';
const tripDirectory=new URL('../../content/trips/',import.meta.url);
const trips=fs.readdirSync(tripDirectory).filter(f=>f.endsWith('.json')).sort().map(f=>JSON.parse(fs.readFileSync(new URL(f,tripDirectory),'utf8')));
const destination=new URL('../public/assets/',import.meta.url);
fs.mkdirSync(new URL('fonts/',destination),{recursive:true});
fs.copyFileSync(new URL('../../assets/brand/holiday-host-256.png',import.meta.url),new URL('logo.png',destination));
fs.copyFileSync(new URL('../../assets/fonts/dm-sans-normal-9fea608a947e6702.woff2',import.meta.url),new URL('fonts/dm-sans.woff2',destination));
const library=trips.map(t=>({slug:t.slug,name:t.name,region:t.region,days:t.days,route:t.route,season:t.season,itinerary:t.itinerary.map(d=>({title:d.title,place:d.place,description:d.description,stay:d.stay}))}));
fs.writeFileSync(new URL('../public/trip-library.json',import.meta.url),JSON.stringify(library));


// Reuse the already licensed/credited public-site photo assets; no external network fetch.
const photoFolder=new URL('destinations/',destination);fs.mkdirSync(photoFolder,{recursive:true});
for(const key of ['dal','gulmarg','gurez-landscape','nubra','bhaderwah','tulian'])fs.copyFileSync(new URL('../../assets/'+key+'-640.jpg',import.meta.url),new URL(key+'-640.jpg',photoFolder));
