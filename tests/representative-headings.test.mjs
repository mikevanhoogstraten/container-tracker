import {test} from 'node:test';
import assert from 'node:assert/strict';
import {nextRepresentativeHeading,representativeHeading,representativeHeadings} from '../src/representative-headings.js';

test('all supplied headings are seen once before cycling, with no repeat on refresh',()=>{
 const values=new Map();
 const storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};
 const n=representativeHeadings.length;
 const cycle=Array.from({length:n+1},()=>nextRepresentativeHeading(storage,()=>.5));
 assert.equal(n,14);
 assert.equal(new Set(cycle.slice(0,n)).size,n);
 for(let i=1;i<cycle.length;i++)assert.notEqual(cycle[i],cycle[i-1]);
 assert.equal(cycle[n],cycle[0]);
});
test('heading stays stable while searching and on component re-entry, and storage failure does not break it',()=>{
 const disabled={getItem(){throw Error('disabled')},setItem(){throw Error('disabled')}};
 assert.equal(nextRepresentativeHeading(disabled,()=>0),representativeHeadings[0]);
 assert.equal(representativeHeading(),representativeHeading());
});
