import {test} from 'node:test';
import assert from 'node:assert/strict';
import {lookupEta,parseShipment} from '../supabase/functions/safecube-eta/shipment-lookup.ts';
import {collect,parsePosition} from '../supabase/functions/safecube-ais/positions.ts';

const ct='ABCD1234567', ref='001234567', eta='2026-12-19', stamp=eta+'T00:00:00Z';
const pod={actual:false,date:stamp,location:{locode:'NLRTM',name:'Rotterdam'}};
const payload=(type,number,extra={})=>({
 metadata:{shipmentNumber:number,shipmentType:type,sealine:'ONEY'},
 route:{pod},containers:[{number:ct,status:'IN_TRANSIT'}],...extra
});
const fail=status=>new Response(null,{status});
function stub(fixtures){
 const calls=[];
 return {calls,fetch:async endpoint=>{
  const q=new URL(endpoint).searchParams;
  const type=q.get('shipmentType');
  calls.push([type,q.get('shipmentNumber'),q.get('sealine')]);
  const fixture=fixtures[type];
  if(fixture instanceof Error)throw fixture;
  return typeof fixture==='number'?fail(fixture):Response.json(fixture);
 }};
}
const run=(stub,reference=ref)=>lookupEta({container:ct,reference,apiKey:'mock',sealine:'ONEY'},stub.fetch);
test('a container ETA short-circuits B/L and booking',async()=>{
 const api=stub({CT:payload('CT',ct)});
 const r=await run(api);
 assert.equal(r.tracking.eta,eta);
 assert.equal(r.tracking.lookup_type,'CT');
 assert.deepEqual(api.calls,[['CT',ct,'ONEY']]);
});
test('same text reference is tried as B/L and then as booking, including leading zeroes',async()=>{
 const api=stub({CT:404,BL:404,BK:payload('BK',ref)});
 const r=await run(api,'  '+ref+'  ');
 assert.deepEqual(api.calls,[['CT',ct,'ONEY'],['BL',ref,'ONEY'],['BK',ref,'ONEY']]);
 assert.equal(r.tracking.eta,eta);
 assert.equal(r.tracking.lookup_type,'BK');
 assert.equal(r.tracking.lookup_reference,ref);
});
test('existing B/L works without trying booking',async()=>{
 const api=stub({CT:404,BL:payload('BL',ref)});
 const r=await run(api);
 assert.deepEqual(r.attempted,['CT','BL']);
 assert.equal(r.tracking.lookup_type,'BL');
});
test('a reference not accepted as B/L can be retried as booking; wrong match will not be used',async()=>{
 const wrong=payload('BK',ref,{containers:[{number:'XYZA7654321'}]});
 const api=stub({CT:404,BL:400,BK:wrong});
 const r=await run(api);
 assert.equal(r.tracking,null);
 assert.equal(r.reason,'no_match');
 assert.deepEqual(r.attempted,['CT','BL','BK']);
 assert.equal(parseShipment(payload('BK','009999999'),ct,ref,'BK').tracking,null);
 assert.equal(parseShipment(payload('BL',ref),ct,ref,'BK').tracking,null);
});
test('partial tracking without ETA does not stop fallback; blank reference does',async()=>{
 const api=stub({CT:payload('CT',ct,{route:{pod:{location:{name:'Rotterdam'}}}}),BL:404,BK:payload('BK',ref)});
 const result=await run(api);
 assert.equal(result.tracking.lookup_type,'BK');
 assert.deepEqual((await run(stub({CT:404}),'   ')).attempted,['CT']);
});
test('no extra calls after a provider failure, rate limit or confirmed arrival',async()=>{
 for(const error of [401,403,429,503,new Error('timeout')]){
  const api=stub({CT:404,BL:error});
  assert.deepEqual((await run(api)).attempted,['CT','BL']);
 }
 const arrived=stub({CT:404,BL:payload('BL',ref,{containers:[{number:ct,status:'DELIVERED'}]})});
 const result=await run(arrived);
 assert.equal(result.reason,'already_arrived');assert.equal(result.tracking.eta,null);
 assert.deepEqual(result.attempted,['CT','BL']);
});
test('shared booking only uses the exact container destination event, not the group ETA',()=>{
 const other={number:'XYZA7654321',status:'IN_TRANSIT'};
 const ambiguous=payload('BK',ref,{containers:[{number:ct,status:'IN_TRANSIT'},other]});
 assert.equal(parseShipment(ambiguous,ct,ref,'BK').tracking.eta,null);
 const event={eventCode:'ARRI',routeType:'SEA',date:'2026-12-25T02:00:00Z',isActual:false,location:{locode:'NLRTM'}};
 ambiguous.containers[0].events=[event];
 assert.equal(parseShipment(ambiguous,ct,ref,'BK').tracking.eta,'2026-12-25');
 ambiguous.containers[0].events.push({...event,date:'2026-12-26T02:00:00Z'});
 assert.equal(parseShipment(ambiguous,ct,ref,'BK').tracking.eta,null);
});
test('AIS only requests a verified already-billed booking and skips edited references',async()=>{
 const candidate={id:'a',container_number:ct,bl_number:ref,tracking_snapshot:{status:'IN_TRANSIT',lookup_type:'BK',lookup_reference:ref,carrier_code:'ONEY'}};
 const ais={status:'OK',data:{lastVesselPosition:{lat:33,lng:14,updatedAt:new Date().toISOString()}}};
 const ship=payload('BK',ref,{routeData:{ais}});
 const calls=[];
 const provider=async x=>{
  const endpoint=new URL(x);calls.push(endpoint);
  return endpoint.pathname.endsWith('/shipments')?Response.json({consumedShipments:[{purchaseObject:ref}],totalElements:1,size:100}):Response.json(ship);
 };
 const rows=await collect([candidate,{...candidate,id:'b',bl_number:'100111112'}], 'mock',provider);
 assert.equal(rows[0].state,'position');assert.equal(rows[1].state,'no_match');
 assert.equal(calls.length,2);
 assert.equal(calls[1].searchParams.get('shipmentType'),'BK');
 assert.equal(calls[1].searchParams.get('shipmentNumber'),ref);
 ship.containers.push({number:'XYZA7654321'});
 assert.equal(parsePosition(ship,ct,'BK',ref).state,'ambiguous_bl');
});
