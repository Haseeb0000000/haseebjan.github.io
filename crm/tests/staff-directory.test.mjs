import {test} from 'node:test';
import assert from 'node:assert/strict';
import {staffNames,staffSelect} from '../public/staff-directory.mjs';
const directory=[{name:'Owner',modules:['enquiries','operations','bookings','tasks']},{name:'Example employee',modules:['operations','tasks']},{name:'Sales employee',modules:['enquiries']}];
const e=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
test('eligible employee lists are module specific',()=>{assert.deepEqual(staffNames(directory,'operations'),['Example employee','Owner']);assert.deepEqual(staffNames(directory,'enquiries'),['Owner','Sales employee']);});
test('existing assignments survive while no-longer-eligible names are not added to new assignments',()=>{assert.match(staffSelect(directory,'operations','Former employee',e),/Former employee \(existing assignment\)/);assert.doesNotMatch(staffSelect(directory,'operations','',e),/Former employee|Sales employee/);});
test('directory controls escape employee names and support unassigned',()=>{assert.match(staffSelect([{name:'<Example>',modules:['tasks']}],'tasks','',e),/&lt;Example>/);assert.match(staffSelect(directory,'tasks','',e),/value="" selected/);});
