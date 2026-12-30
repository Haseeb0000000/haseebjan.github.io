import test from 'node:test';
import assert from 'node:assert/strict';
import {validISO,displayDate,parseDate,monthCells,shiftCalendarMonth,withinBounds} from '../public/control-domain.mjs';
test('dates display day first and retain the ISO form/database value',()=>{
 assert.equal(displayDate('2027-01-12'),'12/01/2027');
 assert.equal(parseDate('12/01/2027'),'2027-01-12');
 assert.equal(parseDate('12-1-2027'),'2027-01-12');
 assert.equal(parseDate('2027-01-12'),'2027-01-12');
 assert.equal(displayDate('2027-01',true),'01/2027');
 assert.equal(parseDate('1/2027',true),'2027-01');
});
test('calendar rejects invalid dates without silent rollover',()=>{
 assert.equal(parseDate('31/02/2027'),'');
 assert.equal(parseDate('29/02/2027'),'');
 assert.equal(parseDate('29/02/2028'),'2028-02-29');
 assert.equal(validISO('1900-02-29'),false);
 assert.equal(validISO('2000-02-29'),true);
 assert.equal(parseDate('00/01/2027'),'');
});
test('calendar grid is Monday-first, handles leap years and crosses year boundaries',()=>{
 const days=monthCells('2028-02');assert.equal(days.length,42);
 assert.equal(days[0].iso,'2028-01-31');assert.ok(days.some(d=>d.iso==='2028-02-29'&&d.inMonth));
 assert.equal(shiftCalendarMonth('2026-12',1),'2027-01');
 assert.equal(shiftCalendarMonth('2027-01',-1),'2026-12');
});
test('date and month selection respect minimum and maximum constraints',()=>{
 assert.equal(withinBounds('2027-01-11','2027-01-12','2027-01-20'),false);
 assert.equal(withinBounds('2027-01-20','2027-01-12','2027-01-20'),true);
 assert.equal(withinBounds('2027-02','2027-01','2027-03',true),true);
 assert.equal(withinBounds('2027-04','2027-01','2027-03',true),false);
});
