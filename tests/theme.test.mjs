import test from 'node:test';
import assert from 'node:assert/strict';
import {THEME_KEY,applyTheme,readTheme} from '../src/theme.js';

test('existing light appearance is the default, with no writes on load',()=>{
 assert.equal(readTheme(new Map()),'light');
 assert.equal(readTheme(new Map([[THEME_KEY,'unknown']])),'light');
});
test('both themes update the page and survive a reload',()=>{
 const values=new Map(),storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
 const root={dataset:{}};
 for(const value of ['dark','light']){
  assert.equal(applyTheme(value,{root,storage}),value);
  assert.equal(root.dataset.theme,value);
  assert.equal(readTheme(storage),value);
 }
});
test('a blocked storage API does not prevent toggling the current page',()=>{
 function blocked(){throw new Error('Storage disabled')}
 const root={dataset:{}};
 assert.equal(readTheme({getItem:blocked}),'light');
 assert.equal(applyTheme('dark',{root,storage:{setItem:blocked}}),'dark');
 assert.equal(root.dataset.theme,'dark');
});
