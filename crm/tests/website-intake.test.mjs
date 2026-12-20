import test from 'node:test';
import assert from 'node:assert/strict';
import {parseWebsiteEnquiry} from '../public/website-intake.mjs';
const message=`Hello The Holiday Host,

I would like to discuss a trip.

Name: Sample Traveller
Phone: +91 99999 00000
Email: sample@example.test
Destination: Kashmir
Journey: Winter in Kashmir
Travellers: 4
Preferred start date: 2027-01-20
Travelling from: Delhi
Children’s ages: 6 and 9
Land budget / person: ₹25,000
Stay preference: Boutique / premium
Travel pace: Relaxed

Preferences:
Snow and sightseeing.
Name: do not override the real name.

Please share a suggested itinerary and a quote for my trip.`;
test('website message maps to a reviewable lead without marketing consent',()=>{
 const r=parseWebsiteEnquiry('Forwarded message\r\n'+message.replaceAll('\n','\r\n'));
 assert.equal(r.name,'Sample Traveller');assert.equal(r.phone,'+91 99999 00000');assert.equal(r.email,'sample@example.test');
 assert.equal(r.destination,'Kashmir');assert.equal(r.trip,'Winter in Kashmir');assert.equal(r.travellers,4);assert.equal(r.start,'2027-01-20');
 assert.equal(r.source,'Website');assert.equal(r.stage,'New');assert.equal(r.marketingConsent,false);assert.equal(r.budget,'₹25,000');
 assert.equal(r.hotelPreference,'Boutique / premium');assert.match(r.notes,/Children’s ages: 6 and 9/);assert.match(r.notes,/Name: do not override/);
 assert.equal(r.id,undefined);
});
test('flexible dates and combined destinations retain uncertainty',()=>{
 const r=parseWebsiteEnquiry(message.replace('2027-01-20','Flexible').replace('Destination: Kashmir','Destination: Combined journey'));
 assert.equal(r.start,'');assert.equal(r.destination,'To discuss');assert.match(r.notes,/Combined journey \(confirm regions\)/);
});
test('incomplete or invalid messages fail closed',()=>{
 for(const bad of ['arbitrary message',message.replace('Email: sample@example.test','Email: invalid'),message.replace('2027-01-20','2027-02-30'),message.replace('Travellers: 4','Travellers: 0'),message.replace('Preferred start date:','Wrong label:'),message.replace('Please share a suggested itinerary and a quote for my trip.',''),message.replace('Phone: +91 99999 00000','Phone: bogus')])assert.throws(()=>parseWebsiteEnquiry(bad));
});
