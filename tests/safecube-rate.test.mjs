import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pacedSafecubeFetch,safecubeSlot} from '../supabase/functions/_shared/safecube-rate.ts';
const endpoint = 'https://api.sinay.ai/container-tracking/api/v2/';
const target=endpoint+'shipment?shipmentType=CT&shipmentNumber=DEMO0000001';
function fixture(responses,budgetMs=42000){
 let t=0,next=0,cooldowns=0,waits=[],calls=[];
 const slot=async backoff=>{
  if(backoff){cooldowns++;next=Math.max(next,t+11000);return 11000;}
  if(next>t)return next-t;
  next=t+1250;return 0;
 };
 const options={budgetMs,now:()=>t,wait:async ms=>{waits.push(ms);t+=ms;},
  request:async (url,init)=>{calls.push({t,url:String(url),signal:init.signal,redirect:init.redirect});return new Response(null,{status:responses.shift()??200});}};
 return {slot,options,waits,calls,cooldowns:()=>cooldowns,now:()=>t};
}
test('ETA, scheduler, positions and credit/rederij checks share admission across separate fetchers',async()=>{
 const x=fixture([]);
 const [eta,cron,ais]=[0,1,2].map(()=>pacedSafecubeFetch(x.slot,x.options));
 await eta(target);await ais(endpoint+'consumption/current-period/shipments');
 await cron(target);await ais(target);await eta(endpoint+'sealines');
 assert.equal(x.calls.length,5);
 for(let i=1;i<x.calls.length;i++)assert.ok(x.calls[i].t-x.calls[i-1].t>=1250);
 assert.ok(x.calls.every(c=>c.signal instanceof AbortSignal&&c.redirect==='error'));
});
test('a provider 429 pauses the whole workspace, then awaits and retries the exact same request once',async()=>{
 const x=fixture([429,429]);
 let sharedCooldown;
 const slot=async flag=>{const wait=await x.slot(flag);if(flag)sharedCooldown=await x.slot(false);return wait};
 const p=pacedSafecubeFetch(slot,x.options);
 assert.equal((await p(target)).status,429);
 assert.deepEqual(x.calls.map(v=>v.url),[target,target]);
 assert.equal(x.cooldowns(),2);assert.equal(sharedCooldown,11000);
 assert.ok(x.calls[1].t-x.calls[0].t>=11000);
});
test('successful retry wins; ordinary provider errors are never retried',async()=>{
 const x=fixture([429,200,502]);
 const p=pacedSafecubeFetch(x.slot,x.options);
 assert.equal((await p(target)).status,200);
 assert.equal((await p(target)).status,502);
 assert.equal(x.cooldowns(),1);assert.equal(x.calls.length,3);
});
test('when there is no time for a retry, return 429 but still cool down all workers',async()=>{
 const x=fixture([429],9000);
 assert.equal((await pacedSafecubeFetch(x.slot,x.options)(target)).status,429);
 assert.equal(x.cooldowns(),1);assert.equal(x.calls.length,1);
});
test('unavailable budget fails closed; expired and cancelled requests never contact Safecube',async()=>{
 for(const data of [-1,null,'0',11001,false]){
  const x=fixture([]);
  const slot=safecubeSlot(async()=>({data,error:null}));
  await assert.rejects(pacedSafecubeFetch(slot,x.options)(target),/budget unavailable/);
  assert.equal(x.calls.length,0);
 }
 const x=fixture([],500);
 await x.slot(false);
 await assert.rejects(pacedSafecubeFetch(x.slot,x.options)(target),/wait budget expired/);
 assert.equal(x.calls.length,0);
 const controller=new AbortController();
 const pending=pacedSafecubeFetch(async()=>1000,{...x.options,budgetMs:42000,signal:controller.signal,wait:()=>new Promise(()=>{})})(target);
 controller.abort(new Error('browser left'));
 await assert.rejects(pending,/browser left/);
 assert.equal(x.calls.length,0);
});
test('rejects other hosts and mutating calls, without using a slot or the provider',async()=>{
 const x=fixture([]);
 const p=pacedSafecubeFetch(async()=>{throw new Error('must not use a slot');},x.options);
 for(const [url,init] of [['https://other.invalid/container-tracking/api/v2/shipment',{}],[target,{method:'POST'}]]){
  await assert.rejects(p(url,init),/Not a Safecube tracking request/);
 }
 assert.equal(x.calls.length,0);
});
