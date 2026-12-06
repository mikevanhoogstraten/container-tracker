import {test} from 'node:test';
import assert from 'node:assert/strict';
import {watchIphoneResume} from '../src/iphone-resume.js';

function setup(userAgent='AppleWebKit iPhone Safari',standalone=true,media=false){
 const win=Object.assign(new EventTarget(),{navigator:{userAgent,standalone},matchMedia:()=>({matches:media})});
 const doc=Object.assign(new EventTarget(),{visibilityState:'visible'});
 let time=0,calls=0;
 const stop=watchIphoneResume(doc,win,()=>calls++,()=>time);
 return {win,doc,stop,set clock(value){time=value},get calls(){return calls},
  visibility(to){doc.visibilityState=to;doc.dispatchEvent(new Event('visibilitychange'))},
  event(type,persisted=false){win.dispatchEvent(Object.assign(new Event(type),{persisted}))}};
}

test('updates each time the installed iPhone app returns, not on initial pageshow or when hidden',()=>{
 const state=setup();
 state.event('pageshow');state.event('focus');
 assert.equal(state.calls,0);
 for(let i=0;i<2;i++){
  state.event('blur');state.visibility('hidden');state.event('focus');
  assert.equal(state.calls,i);
  state.visibility('visible');state.event('focus');state.event('pageshow',true);
  assert.equal(state.calls,i+1);
 }
 state.stop();state.visibility('hidden');state.visibility('visible');
 assert.equal(state.calls,2);
});
test('handles iOS restore and focus fallbacks without continuously refreshing',()=>{
 const state=setup('iPhone',false,true);
 state.event('pageshow',true);
 state.event('pageshow',true);
 assert.equal(state.calls,1);
 state.clock=900;
 state.event('blur');state.event('focus');state.event('focus');
 assert.equal(state.calls,2);
});
test('does not refresh regular iPhone tabs or desktop apps on return',()=>{
 for(const state of [setup('iPhone',false),setup('Windows',true,true)]){
  state.visibility('hidden');state.visibility('visible');state.event('pageshow',true);
  assert.equal(state.calls,0);
 }
});
