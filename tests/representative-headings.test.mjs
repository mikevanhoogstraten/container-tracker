import {test} from 'node:test';
import assert from 'node:assert/strict';
import {nextRepresentativeHeading,representativeHeading,representativeHeadings} from '../src/representative-headings.js';

test('all 38 headings are unique and each refresh can draw any item except the previous one',()=>{
 const values=new Map();
 let previous;
 const storage={getItem:()=>previous,setItem:(key,value)=>values.set(key,value)};
 const n=representativeHeadings.length;
 assert.equal(n,38);
 assert.equal(new Set(representativeHeadings).size,n);
 for(let last=0;last<n;last++){
  previous=String(last);
  const drawn=Array.from({length:n-1},(_,i)=>nextRepresentativeHeading(storage,()=>(i+.5)/(n-1)));
  assert.deepEqual(drawn,representativeHeadings.filter((_,i)=>i!==last));
 }
 previous=null;
 assert.equal(nextRepresentativeHeading(storage,()=>.999),representativeHeadings[n-1]);
 previous='corrupt';
 assert.equal(nextRepresentativeHeading(storage,()=>0),representativeHeadings[0]);
});
test('heading stays stable while searching and on component re-entry, and storage failure does not break it',()=>{
 const disabled={getItem(){throw Error('disabled')},setItem(){throw Error('disabled')}};
 assert.equal(nextRepresentativeHeading(disabled,()=>0),representativeHeadings[0]);
 assert.equal(representativeHeading(),representativeHeading());
});

test('timed rotation avoids repeating the visible heading without browser storage',()=>{
 const first=representativeHeading();
 const second=representativeHeading(true);
 assert.notEqual(first,second);
 assert.equal(representativeHeading(),second);
 assert.equal(nextRepresentativeHeading(undefined,()=>0,representativeHeadings[0]),representativeHeadings[1]);
});
