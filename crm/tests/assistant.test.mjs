import test from 'node:test';
import assert from 'node:assert/strict';
import {recordDraft,recordTasks} from '../public/assistant-domain.mjs';
import {blankWorkspace} from '../public/features-domain.mjs';

test('record-based assistant covers briefing, quote checks and expired supplier rates without AI',()=>{
 const data=blankWorkspace();
 data.enquiries=[{id:'e',name:'Example traveller',destination:'Kashmir',stage:'New',travellers:2}];
 data.tasks=[{enquiryId:'e',title:'Discuss hotels',due:'2020-01-01',done:false}];
 data.quotes=[{enquiryId:'e',title:'Winter',items:[{qty:1,rate:100,label:'Stay'}],status:'Draft'}];
 data.suppliers=[{name:'Example hotel',type:'Hotel',verified:true,rate:'5000',validUntil:'2020-01-01'}];
 assert.match(recordDraft(data,'briefing'),/Discuss hotels — Example traveller/);
 assert.match(recordDraft(data,'summary','e'),/Kashmir/);
 assert.match(recordDraft(data,'quote-review','e'),/Add a validity date/);
 assert.match(recordDraft(data,'hotel-compare'),/Expired rate/);
 assert.match(recordDraft(data,'summary','missing'),/No enquiries recorded/);
 assert.equal(recordTasks.has('reply'),false);
});
