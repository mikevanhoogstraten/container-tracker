import {test} from 'node:test';
import assert from 'node:assert/strict';
import {aisCacheKey,mergeAisResults,readAisCache,writeAisCache} from '../src/ais-cache.js';

const now=Date.parse('2026-12-07T08:00:00Z');
const c={id:'a',container_number:'OOCU0000000',vessel:'Demo Ship',voyage_number:'A1'};
const live={state:'position',lat:21,lng:42,observedAt:'2026-12-06T16:00:00Z',vessel:'Demo Ship',imo:'9516416'};
const run=(row,previous={},ship=c,time=now)=>mergeAisResults([ship],{a:row},previous,time);
const cache=run(live).cache;

test('a later no-AIS response shows only the original measurement and marks it as cached',()=>{
 for(const state of ['no_ais','request_failed','credits_unknown','not_tracked']){
  assert.deepEqual(run({state},cache).positions.a,{...live,mmsi:undefined,cached:true});
 }
 assert.deepEqual(run({state:'no_ais'}).positions.a,{state:'no_ais'});
});

test('older provider data cannot replace a newer measurement, but a new position clears the fallback flag',()=>{
 const old={...live,observedAt:'2026-12-05T16:00:00Z'};
 assert.equal(run(old,cache).positions.a.cached,true);
 assert.equal(run(old,cache).positions.a.observedAt,live.observedAt);
 const fresh={...live,observedAt:'2026-12-07T07:59:00Z'};
 assert.equal(run(fresh,cache).positions.a.cached,undefined);
 assert.equal(run(fresh,cache).positions.a.observedAt,fresh.observedAt);
});

test('stale measurements or changed voyage or vessel never qualify',()=>{
 assert.equal(run({state:'no_ais'},cache,c,now+72*3600000).positions.a.state,'no_ais');
 for(const changed of [{vessel:'Other ship'},{voyage_number:'B2'},{container_number:'TCLU0000000'}]){
  assert.equal(run({state:'no_ais'},cache,{...c,...changed}).positions.a.state,'no_ais');
 }
 for(const state of ['not_sailing','no_match','ambiguous_bl','access_denied']){
  assert.deepEqual(run({state},cache).cache,{});
  assert.equal(run({state},cache).positions.a.state,state);
 }
 assert.deepEqual(mergeAisResults([],{},cache,now).cache,{});
});

test('local storage is scoped by account, tolerates corruption, and supports removal on logout',()=>{
 const m=new Map();const storage={getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};
 const a=aisCacheKey('a'),b=aisCacheKey('b');
 writeAisCache(storage,a,cache);
 assert.equal(readAisCache(storage,a).a.position.lat,21);
 assert.deepEqual(readAisCache(storage,b),{});
 m.set(b,'invalid');
 assert.deepEqual(readAisCache(storage,b),{});
 writeAisCache(storage,a,{});
 assert.equal(m.has(a),false);
});

test('auto AIS refresh is decided by device, not window width',async()=>{
 const {autoRefreshAis}=await import('../src/ais-cache.js');
 assert.equal(autoRefreshAis({platform:'Win32',userAgent:'Mozilla Windows Chrome',maxTouchPoints:8,userAgentData:{mobile:false}}),false);
 assert.equal(autoRefreshAis({platform:'MacIntel',userAgent:'Mozilla Macintosh',maxTouchPoints:0}),false);
 assert.equal(autoRefreshAis({platform:'MacIntel',userAgent:'Mozilla Macintosh',maxTouchPoints:5}),true);
 assert.equal(autoRefreshAis({platform:'iPhone',userAgent:'Mozilla iPhone',maxTouchPoints:5}),true);
 assert.equal(autoRefreshAis({userAgentData:{mobile:true}}),true);
 assert.equal(autoRefreshAis({userAgent:'Linux Android Tablet'}),true);
});
