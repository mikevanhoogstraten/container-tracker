import {test} from 'node:test';
import assert from 'node:assert/strict';
import {nextRepresentativeHeading} from '../src/representative-headings.js';

const quotes=Array.from({length:38},(_,i)=>({id:i+1,quote:'Fixture '+i,author:'Example'}));
test('each refresh can draw any item except the previous one',()=>{
 let previous;
 const storage={getItem:()=>previous,setItem:()=>{}};
 const n=quotes.length;
 for(const last of quotes){
  previous=String(last.id);
  const drawn=Array.from({length:n-1},(_,i)=>nextRepresentativeHeading(quotes,storage,()=>(i+.5)/(n-1)));
  assert.deepEqual(drawn,quotes.filter(q=>q!==last));
 }
 previous=null;
 assert.equal(nextRepresentativeHeading(quotes,storage,()=>.999),quotes[n-1]);
 previous='corrupt';
 assert.equal(nextRepresentativeHeading(quotes,storage,()=>0),quotes[0]);
});
test('timed rotation does not repeat without browser storage and preserves author pairing',()=>{
 const disabled={getItem(){throw Error('disabled')},setItem(){throw Error('disabled')}};
 assert.equal(nextRepresentativeHeading(quotes,disabled,()=>0,quotes[0].id),quotes[1]);
 assert.equal(nextRepresentativeHeading([quotes[0]],disabled,()=>0,quotes[0].id),quotes[0]);
 assert.equal(nextRepresentativeHeading([],disabled,()=>0),null);
});
