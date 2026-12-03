import {test} from 'node:test';
import assert from 'node:assert/strict';
import {collect,parsePosition} from '../supabase/functions/safecube-ais/positions.ts';

const first='ZZZZ1000004', second='ABCU1234567';
const p={lat:51.28157,lng:4.253457,updatedAt:'2026-12-03T14:43:00Z'};
const now=Date.parse('2026-12-03T16:00:00Z');
const shipment=(number=first,type='CT')=>({
  metadata:{shipmentNumber:number,shipmentType:type,shippingStatus:'IN_TRANSIT'},
  containers:[{number:first,status:'IN_TRANSIT'}],
  routeData:{coordinates:{lat:1,lng:2},ais:{status:'OK',data:{
    vessel:{name:'Example Ship',imo:9298698,mmsi:367775000},lastVesselPosition:{...p}
  }}}
});
const candidate=(container_number,id)=>({container_number,id,tracking_snapshot:{status:'IN_TRANSIT',lookup_type:'CT',carrier_code:'MAEU'}});
test('only the confirmed AIS position is shown',()=>{
  const parsed=parsePosition(shipment(),first,'CT',first,now);
  assert.deepEqual(parsed,{state:'position',lat:p.lat,lng:p.lng,observedAt:'2026-12-03T14:43:00.000Z',
    vessel:'Example Ship',imo:'9298698',mmsi:'367775000'});
  const data=shipment();
  delete data.routeData.ais;
  assert.equal(parsePosition(data,first,'CT',first,now).state,'no_ais');
});
test('excludes missing, impossible, not-on-board and arrived readings',()=>{
  for(const [mutate,expected] of [
    [d=>d.routeData.ais.data.lastVesselPosition.lat=null,'no_ais'],
    [d=>d.routeData.ais.data.lastVesselPosition.lat=91,'no_ais'],
    [d=>d.routeData.ais.data.lastVesselPosition.updatedAt='2026-12-05T00:00:00Z','no_ais'],
    [d=>d.routeData.ais.status='NOT_ON_BOARD','not_sailing'],
    [d=>d.route={pod:{actual:true}},'not_sailing'],
    [d=>d.containers=[],'no_match'],
  ]){
    const data=shipment();
    mutate(data);
    assert.equal(parsePosition(data,first,'CT',first,now).state,expected);
  }
});
test('a BL position is only linked when the one container matches',()=>{
  const bl='MAEUABC123',data=shipment(bl,'BL');
  assert.equal(parsePosition(data,first,'BL',bl,now).state,'position');
  data.containers.push({number:second,status:'IN_TRANSIT'});
  assert.equal(parsePosition(data,first,'BL',bl,now).state,'ambiguous_bl');
});
test('only exact previously billed identifiers are looked up',async()=>{
  let requests=0;
  const result=await collect([candidate(first,'a'),candidate(second,'b')],'fake',async input=>{
    const url=new URL(String(input));
    if(url.pathname.includes('/consumption/'))return Response.json({
      consumedShipments:[{purchaseObject:first}],totalElements:1,page:0,size:100
    });
    requests++;
    assert.equal(url.searchParams.get('shipmentNumber'),first);
    assert.equal(url.searchParams.get('route'),'true');
    assert.equal(url.searchParams.get('ais'),'true');
    const data=shipment();
    data.routeData.ais.data.lastVesselPosition.updatedAt=new Date().toISOString();
    return Response.json(data);
  });
  assert.equal(requests,1);
  assert.equal(result[0].state,'position');
  assert.equal(result[1].state,'not_tracked');
});
test('credit status failure never falls through to a shipment lookup',async()=>{
  let requests=0;
  const result=await collect([candidate(first,'a')],'fake',async input=>{
    assert.match(String(input),/consumption/);
    requests++;
    return new Response('fail',{status:503});
  });
  assert.equal(requests,1);
  assert.equal(result[0].state,'credits_unknown');
});
