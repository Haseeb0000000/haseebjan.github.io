import test from 'node:test';
import assert from 'node:assert/strict';
import {validTheme,oppositeTheme,readTheme,rememberTheme,themeStorageKey} from '../public/theme.mjs';
test('dark is the default theme and invalid storage values are ignored',()=>{
 assert.equal(readTheme(undefined),'dark');
 assert.equal(validTheme('nonsense'),'dark');
 assert.equal(oppositeTheme('dark'),'light');
 assert.equal(oppositeTheme('light'),'dark');
});
test('chosen appearance persists without network or customer data',()=>{
 const values=new Map(),storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
 assert.equal(rememberTheme(storage,'light'),'light');
 assert.equal(values.get(themeStorageKey),'light');
 assert.equal(readTheme(storage),'light');
 assert.equal(rememberTheme(storage,'dark'),'dark');
 assert.equal(readTheme(storage),'dark');
});
test('blocked browser storage does not stop CRM loading',()=>{
 const storage={getItem(){throw Error('blocked')},setItem(){throw Error('blocked')}};
 assert.equal(readTheme(storage),'dark');
 assert.equal(rememberTheme(storage,'light'),'light');
});
