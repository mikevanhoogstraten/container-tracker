import {test} from 'node:test';
import {strict as a} from 'node:assert';
import {fetchVesselRoute,readVesselRoute} from '../supabase/functions/safecube-ais/vessel-route.ts';
import {routeSegments,acceptsRoute} from '../src/vessel-route.js';
const name='ONE EXAMPLE',imo='9952713',now=Date.parse('2026-12-14T08:00:00Z');
const pt=(h,lng)=>({dateTime:new Date(now-h*3600000).toISOString(),coordinates:{lat:52,lng}});
const fixture={statusCode:'OK',vessel:{imo:Number(imo),name},query:{vesselIMONumber:imo},positions:[pt(1,5),pt(4,4),pt(2,3)]};
test('real history response preserves only validated points in chronological time',()=>{
 const r=readVesselRoute(fixture,name,imo,now-7*86400000,now);
 a.equal(r.points.length,3);a.equal(r.points[0].lng,4);a.equal(r.points.at(-1).lng,5);
 for(const p of [{...fixture,positions:[pt(1,4),pt(1,3)]},{...fixture,vessel:{name,imo:1111111}},{...fixture,query:{vesselIMONumber:1111111}},{...fixture,positions:[pt(-5,5),pt(-2,3)]}])a.equal(readVesselRoute(p,name,imo,now-7*86400000,now),null);
});
test('breaks long gaps, jumps and the antimeridian instead of drawing false links',()=>{
 const pts=[[1,178.5],[2,179], [5,-179], [6,-178.7],[29,-178.5],[30,-178.1],[31,-140]].map(([h,lng])=>({lat:30,lng,at:new Date(now+h*3600000).toISOString()}));
 const s=routeSegments(pts);a.deepEqual(s.map(x=>x.length),[2,2,2]);
});
test('calls exact ship search then history for one ship, never container data',async()=>{
 const calls=[];const r=await fetchVesselRoute(name,'test',async u=>{
  calls.push(u.pathname);a.equal(u.origin,'https://api.tracking.one');
  if(u.pathname.endsWith('search'))return Response.json({statusCode:'OK',success:true,vessels:[{name,imo}]});
  a.equal(u.searchParams.get('vesselIMONumber'),imo);a.equal(u.searchParams.get('interval'),'3h');
  a.equal(u.searchParams.get('startDate'),'2026-12-01');return Response.json(fixture);
 },undefined,now);
 a.deepEqual(calls,['/v1/vessels/search','/v1/vessels/position-history']);a.equal(r.state,'route');
 a(acceptsRoute(r.route,{imo,name}));a(!acceptsRoute(r.route,{imo:'1234567',name}));
});
test('used by approved roles only and rejects requests for multiple routes before any provider I/O',async()=>{
 const {createAisHandler}=await import('../supabase/functions/safecube-ais/handler.ts');
 const id='37d4da22-1603-43c7-8fd0-84bb57b0a30a';
 let role='user';
 const fake=()=>({auth:{getUser:async()=>({data:{user:{id}}})},rpc:async()=>({data:role})});
 const h=createAisHandler(fake,()=> 'test',async()=>a.fail('provider invoked'));
 const req=ids=>new Request('https://test.invalid',{method:'POST',headers:{Authorization:'Bearer fixture'},body:JSON.stringify({action:'vessel_route',containerIds:ids})});
 a.equal((await h(req([id]))).status,403);role='inkoop';a.equal((await h(req([id,id]))).status,400);
});
