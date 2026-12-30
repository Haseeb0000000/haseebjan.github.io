import test from 'node:test';
import assert from 'node:assert/strict';
import {makeCatalogRecord,validateCatalog,catalogPlan,draftFromCatalog,cleanPlan} from '../public/catalog-domain.mjs';
import {validateExtended} from '../public/features-domain.mjs';
import {canViewSection} from '../public/access.mjs';
const plan={summary:'Kashmir holiday',inclusions:'Breakfast',policies:'Subject to availability',notes:'Private',enquiryId:'customer',days:[{title:'Arrival',description:'Explore the lake',place:'Srinagar',stay:'Hotel to confirm',meals:'Breakfast',activities:'Walk',hotelCategory:'Comfort',confirmation:'secret'}]};
test('standalone package strips private metadata and copies structured details into independent unsaved draft',()=>{
 const record=makeCatalogRecord({kind:'Trip package',title:'Lake escape',destination:'Kashmir',plan});
 validateExtended('templates',record);
 assert.equal(record.plan.enquiryId,undefined);assert.equal(record.plan.notes,undefined);assert.equal(record.plan.days[0].confirmation,undefined);
 const draft=draftFromCatalog(record,'lead-id');assert.equal(draft.enquiryId,'lead-id');assert.equal(draft.reviewStatus,'Draft');assert.equal(draft.id,undefined);assert.equal(draft.days[0].hotelCategory,'Comfort');assert.equal(draft.inclusions,'Breakfast');
 draft.days[0].title='Changed';assert.equal(record.plan.days[0].title,'Arrival');
});
test('destination day blocks round-trip and reject multi-day records',()=>{
 const record=makeCatalogRecord({kind:'Day block',title:'Srinagar',plan:cleanPlan(plan,0)});validateCatalog(record);assert.equal(catalogPlan(record).days[0].activities,'Walk');
 record.plan.days.push(record.plan.days[0]);assert.throws(()=>validateCatalog(record),/exactly one/);
});
test('legacy text templates stay usable and malformed templates fail safely',()=>{
 assert.equal(catalogPlan({kind:'Trip package',body:'Day 1: Arrival\nWelcome to Srinagar'}).days[0].title,'Arrival');
 assert.throws(()=>catalogPlan({kind:'Day block',body:'No headings'}));
});
test('service items require a unit and remain separate from travel plans',()=>{
 const record=makeCatalogRecord({kind:'Service item',title:'Airport transfer',unit:'Per trip'});validateExtended('templates',record);assert.equal(record.plan,undefined);assert.throws(()=>draftFromCatalog(record,'abc'));assert.throws(()=>validateCatalog({...record,unit:'invalid'}));
});
test('library access follows owner-controlled template permissions',()=>{
 assert.equal(canViewSection({role:'staff',permissions:{templates:'view'}},'catalog'),true);assert.equal(canViewSection({role:'staff',permissions:{templates:'none'}},'catalog'),false);assert.equal(canViewSection({role:'owner'},'catalog'),true);
});
test('structured package validation rejects hidden nested fields and oversized entries',()=>{
 const record=makeCatalogRecord({kind:'Trip package',title:'Lake escape',plan});
 assert.throws(()=>validateCatalog({...record,plan:{...record.plan,notes:'private'}}),/Invalid reusable/);
 assert.throws(()=>validateCatalog({...record,plan:{days:[{...record.plan.days[0],description:'x'.repeat(6001)}]}}));
});
