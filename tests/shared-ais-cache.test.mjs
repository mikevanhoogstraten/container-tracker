import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resolveSharedPositions} from '../supabase/functions/safecube-ais/shared-cache.ts';
import {mergeAisResults} from '../src/ais-cache.js';
const now=Date.parse('2026-12-07T10:00:00Z');
const candidate={id:'a',container_number:'ABCU1234567',bl_number:'PRIVATE-REF',vessel:'ONE EXAMPLE',voyage_number:'007W',carrier_override:'ONE',discharge_port_code:'NLRTM',
 tracking_snapshot:{vessel:'ONE EXAMPLE',lookup_type:'BL',lookup_reference:'PRIVATE-REF',carrier_code:'ONEY',pod_code:'NLRTM'}};
const good={id:'a',state:'position',lat:21.5,lng:58.3,observedAt:'2026-12-07T07:15:00Z',vessel:'ONE EXAMPLE',imo:'7654321',mmsi:'987654321'};
const missing={id:'a',state:'no_ais'};
const run=(candidate,row,persist)=>resolveSharedPositions([candidate],[row],persist,now,now);
function memory(){
 const m=new Map();
 return async rows=>{
  for(const r of rows){
   const key=r.id+':'+r.signature;
   if(r.action==='forget')m.delete(key);
   if(r.action==='save'&&(!m.has(key)||Date.parse(r.position.observedAt)>=Date.parse(m.get(key).observedAt)))m.set(key,r.position);
  }
  return rows.flatMap(r=>{
   const position=m.get(r.id+':'+r.signature);
   return position?[{container_id:r.id,signature:r.signature,position}]:[];
  });
 };
}
test('device B gets device A’s last measured position, grey with original time and no reference sent to storage',async()=>{
 const remember=memory();
 const persist=async rows=>{
  assert.doesNotMatch(JSON.stringify(rows),/PRIVATE-REF/);
  assert.match(rows[0].signature,/^[a-f0-9]{64}$/);
  return remember(rows);
 };
 const [fresh]=await run(candidate,good,persist);
 assert.equal(fresh.cached,undefined);
 const [otherDevice]=await run(candidate,missing,persist);
 assert.equal(otherDevice.cached,true);
 assert.equal(otherDevice.observedAt,good.observedAt);
 const client=mergeAisResults([candidate],{a:otherDevice},{},now);
 assert.equal(client.positions.a.cached,true);
 assert.equal(client.positions.a.observedAt,good.observedAt);
});
test('no fallback for a different voyage, ship, booking or carrier, or when not aboard',async()=>{
 const persist=memory();
 await run(candidate,good,persist);
 for(const changed of [{voyage_number:'008W'},{tracking_snapshot:{...candidate.tracking_snapshot,vessel:'OTHER SHIP'}},
  {bl_number:'OTHER-REF'},{carrier_override:'HMM'}]){
  assert.deepEqual(await run({...candidate,...changed},missing,persist),[missing]);
 }
 const invalid={id:'a',state:'not_sailing'};
 assert.deepEqual(await run(candidate,invalid,persist),[invalid]);
 assert.deepEqual(await run(candidate,missing,persist),[missing]);
});
test('newer saved beats older fresh; expiry and failure never manufacture positions',async()=>{
 const persist=memory();
 await run(candidate,good,persist);
 const [retained]=await run(candidate,{...good,observedAt:'2026-12-06T09:00:00Z'},persist);
 assert.equal(retained.observedAt,good.observedAt);
 assert.equal(retained.cached,true);
 const [expired]=await resolveSharedPositions([candidate],[missing],persist,now,now+73*3600000);
 assert.deepEqual(expired,missing);
 const fail=()=>{throw new Error('test');};
 assert.deepEqual(await run(candidate,good,fail),[good]);
 assert.deepEqual(await run(candidate,missing,fail),[missing]);
});

test('actual AIS handler shares an already-billed provider result between authorized requests, never to an unapproved account',async()=>{
 const {createAisHandler}=await import('../supabase/functions/safecube-ais/handler.ts');
 const c={...candidate,id:'37d4da22-1603-43c7-8fd0-84bb57b0a30a',bl_number:null,
  tracking_snapshot:{status:'IN_TRANSIT',vessel:'ONE EXAMPLE',lookup_type:'CT',carrier_code:'ONEY'}};
 const persist=memory();
 let role='inkoop', sources=0, storage=0, later=false, creditChecks=0, budgetChecks=0, apiKey='fake', cacheOnly=false;
 const fakeClient=(_url,key)=>({
  auth:{getUser:async()=>({data:{user:{id:'demo'}}})},
  rpc:async(name,params)=>{
   if(name==='get_tracker_role')return {data:role};
   assert.equal(key,'admin');if(name==='safecube_request_slot'){budgetChecks++;return {data:0,error:null};}assert.equal(name,'sync_latest_safecube_ais');storage++;
   if(cacheOnly)assert.ok(params.p_rows.every(r=>r.action==='read'));
   return {data:await persist(params.p_rows)};
  },
  from:()=>{
   const q={select:()=>q,in:()=>q,eq:()=>q,is:async()=>{throw Error('wrong chain')}};
   q.is=()=>({eq:async()=>({data:[c]})});
   return q;
  }
 });
 const observedAt=new Date(Date.now()-60000).toISOString();
 const provider=async input=>{
  const u=new URL(String(input));
  if(u.pathname.includes('/consumption/')){creditChecks++;return Response.json({consumedShipments:[{purchaseObject:c.container_number}]});}
  sources++;
  assert.equal(u.searchParams.get('shipmentNumber'),c.container_number);
  return Response.json({metadata:{shipmentNumber:c.container_number,shipmentType:'CT',shippingStatus:'IN_TRANSIT'},
   containers:[{number:c.container_number,status:'IN_TRANSIT'}],routeData:{ais:later?{status:'NO_AIS_DATA'}:
    {status:'OK',data:{vessel:{name:'ONE EXAMPLE',imo:7654321},lastVesselPosition:{lat:52,lng:8,updatedAt:observedAt}}}}});
 };
 const h=createAisHandler(fakeClient,name=>({SUPABASE_URL:'https://test.invalid',SUPABASE_ANON_KEY:'anon',SUPABASE_SERVICE_ROLE_KEY:'admin',SAFECUBE_API_KEY:apiKey})[name],provider);
 const send=(action)=>h(new Request('https://test.invalid',{method:'POST',headers:{Authorization:'Bearer fake'},
  body:JSON.stringify({containerIds:[c.id],action})}));
 cacheOnly=true;apiKey=undefined;
 const unknown=(await (await send('cached_positions')).json()).items[0];
 assert.equal(unknown.state,'cache_miss');assert.equal(budgetChecks,0);assert.equal(creditChecks,0);
 cacheOnly=false;apiKey='fake';
 const first=(await (await send()).json()).items[0];
 assert.equal(first.observedAt,observedAt);assert.equal(first.cached,undefined);
 role='vertegenwoordiger';later=true;
 const second=(await (await send()).json()).items[0];
 assert.equal(second.cached,true);assert.equal(second.observedAt,observedAt);
 cacheOnly=true;apiKey=undefined;
 for(const r of ['inkoop','vertegenwoordiger']){
  role=r;
  const cached=(await (await send('cached_positions')).json()).items[0];
  assert.equal(cached.cached,true);assert.equal(cached.observedAt,observedAt);
 }
 assert.equal((await send('wrong-action')).status,400);
 role=null;
 assert.equal((await send('cached_positions')).status,403);
 assert.equal(storage,5);assert.equal(sources,2);assert.equal(creditChecks,2);assert.equal(budgetChecks,4);
});
