import test from 'node:test';
import assert from 'node:assert/strict';
import {monthDays,shiftMonth,leadSnapshot} from '../public/workspace-views.mjs';
test('Calendar grids include complete Monday-first weeks and leap day',()=>{
 const days=monthDays('2028-02');assert.equal(days[0].date,'2028-01-31');assert.equal(days.length%7,0);assert.equal(days.filter(d=>d.inMonth).length,29);assert.ok(days.some(d=>d.date==='2028-02-29'));
});
test('Calendar month controls roll across year boundaries',()=>{
 assert.equal(shiftMonth('2026-12',1),'2027-01');assert.equal(shiftMonth('2027-01',-1),'2026-12');
});
test('Lead period snapshot reflects current stage and recorded sources only',()=>{
 const rows=[{createdAt:'2026-12-01T12:00:00Z',stage:'New',source:'Website'},{createdAt:'2026-12-30',stage:'Booked',source:'Website'},{createdAt:'2026-11-30',stage:'Booked',source:'Referral'},{stage:'New'}];
 const result=leadSnapshot(rows,['New','Booked'],'30','2026-12-30');assert.equal(result.count,2);assert.equal(result.rate,50);assert.deepEqual(result.sources,[{name:'Website',count:2}]);assert.equal(leadSnapshot(rows,['New','Booked'],'all','2026-12-30').count,4);
});
