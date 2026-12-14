import {test} from 'node:test';
import assert from 'node:assert/strict';
import {collectTrackingOne,exactVesselImo,measuredPosition} from '../supabase/functions/safecube-ais/tracking-one-ais.ts';
import {createAisHandler} from '../supabase/functions/safecube-ais/handler.ts';
const ship='ONE RECOMMENDATION',imo='9952713',c1={id:'37d4da22-1603-43c7-8fd0-84bb57b0a30a',container_number:'ABCU1234567',vessel:ship},c2={...c1,id:'37d4da22-1603-43c7-8fd0-84bb57b0a30b',container_number:'ABCU1234568',vessel:'OTHER SHIP'};
const now=Date.now();
const search={success:true,statusCode:'OK',vessels:[{name:ship,imo:Number(imo)}]};
const position={success:true,statusCode:'OK',vessel:{name:ship,imo:Number(imo)},position:{source:'AIS',dateTime:new Date(now-60000).toISOString(),coordinates:{lat:52,lng:8},course:158.2,speed:14}};
test('only unique exact name, matching IMO, and timestamped measured AIS',()=>{
 assert.equal(exactVesselImo(search,ship),imo);
 assert.equal(exactVesselImo({...search,vessels:[...search.vessels,...search.vessels]},ship),null);
 assert.equal(exactVesselImo({...search,statusCode:'PARTIAL_RESULT'},ship),null);
 const r=measuredPosition(position,ship,imo,now);assert.equal(r.provider,'Tracking One');assert.equal(r.course,158.2);
 for(const p of [{...position,position:null,estimatedPosition:position.position},{...position,position:{...position.position,source:'ESTIMATED'}},{...position,position:{...position.position,dateTime:new Date(now-73*3600000).toISOString()}},{...position,vessel:{name:ship,imo:1234567}}])assert.equal(measuredPosition(p,ship,imo,now),null);
});
test('deduplicates vessel lookups and never sends container data',async()=>{
 const paths=[];
 const r=await collectTrackingOne([c1,{...c1,id:c2.id}], 'fake',async url=>{
  assert.equal(url.origin,'https://api.tracking.one');assert.doesNotMatch(String(url),/ABCU/);paths.push(url.pathname);
  return Response.json(url.pathname.endsWith('/search')?search:position);
 });
 assert.equal(r.size,2);assert.deepEqual(paths,['/v1/vessels/search','/v1/vessels/position']);
});
test('handler uses reserve only for misses and cache action calls neither source',async()=>{
 const paths=[];
 const fakeClient=()=>({auth:{getUser:async()=>({data:{user:{id:'demo'}}})},
  rpc:async(name,params)=>{
   if(name==='get_tracker_role')return {data:'inkoop'};
   if(name==='safecube_request_slot')return {data:0,error:null};
   assert.equal(name,'sync_latest_safecube_ais');return {data:params.p_rows.filter(x=>x.action==='save').map(x=>({container_id:x.id,signature:x.signature,position:x.position}))};
  },from:()=>{const q={select:()=>q,in:()=>q,eq:()=>q,is:()=>({eq:async()=>({data:[c1,c2]})})};return q;}});
 const h=createAisHandler(fakeClient,n=>({SUPABASE_URL:'https://test.invalid',SUPABASE_ANON_KEY:'test',SUPABASE_SERVICE_ROLE_KEY:'admin',SAFECUBE_API_KEY:'reserve',TRACKING_ONE_API_KEY:'primary'})[n],async input=>{
  const u=new URL(String(input));paths.push(u.pathname);
  if(u.pathname.endsWith('/search'))return Response.json(u.searchParams.get('vesselName')===ship?search:{success:false});
  if(u.pathname.endsWith('/position'))return Response.json(position);
  if(u.pathname.includes('/consumption/'))return Response.json({consumedShipments:[{purchaseObject:c2.container_number}],size:100,totalElements:1});
  assert.equal(u.searchParams.get('shipmentNumber'),c2.container_number);
  return Response.json({metadata:{shipmentNumber:c2.container_number,shipmentType:'CT',shippingStatus:'IN_TRANSIT'},containers:[{number:c2.container_number,status:'IN_TRANSIT'}],routeData:{ais:{status:'OK',data:{vessel:{name:c2.vessel},lastVesselPosition:{lat:52,lng:6,updatedAt:position.position.dateTime}}}}});
 });
 const request=action=>new Request('https://test.invalid',{method:'POST',headers:{Authorization:'Bearer fixture'},body:JSON.stringify({containerIds:[c1.id,c2.id],action})});
 const cache=await h(request('cached_positions'));assert.equal(cache.status,200);assert.deepEqual(paths,[]);
 const real=await (await h(request('refresh'))).json();
 assert.deepEqual(real.items.map(r=>r.provider),['Tracking One','Safecube']);
 assert.equal(paths.filter(x=>x.endsWith('/shipment')).length,1);
});
