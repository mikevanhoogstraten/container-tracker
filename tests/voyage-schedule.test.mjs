import {test} from 'node:test';
import assert from 'node:assert/strict';
import {voyageIdentity,parseVoyageSchedule,lookupVoyageSchedule} from '../supabase/functions/safecube-eta/voyage-schedule.ts';
import {parseShipment} from '../supabase/functions/safecube-eta/shipment-lookup.ts';

const now=Date.parse('2026-12-04T08:30:00Z');
const criteria={vessel:'ONE Atlas',voyage:'0065W',portCode:'NLRTM',carrier:'ONEY'};
const row=(patch={})=>({
 vessel:{name:'ONE ATLAS',imo:9305673},location:{unLocode:'NLRTM',name:'Rotterdam',timeZone:'Europe/Amsterdam'},
 arrival:{voyageNumber:'0065W',dateTime:'2026-12-10T07:00:00+01:00',dateOnly:'2026-12-10',eventClassifierCode:'EST'},
 departure:{voyageNumber:'0066W',dateTime:'2026-12-11T00:00:00+01:00',dateOnly:'2026-12-11',eventClassifierCode:'EST'},...patch
});
const data=(rows,patch={})=>({statusCode:'OK',query:{UNLocationCode:'NLRTM',carrierCode:'ONEY'},carrierSchedules:[{
 carrier:{code:'ONEY'},fetchedAt:'2026-12-04T08:29:00Z',portCalls:rows}],...patch});
const parse=x=>parseVoyageSchedule(x,voyageIdentity(criteria),now);
test('optional but exact ship, voyage, port, and carrier are required',()=>{
 assert.deepEqual(voyageIdentity({...criteria,vessel:'  one   Atlas ',voyage:'0065w'}),{...criteria,vessel:'ONE ATLAS'});
 for(const key of Object.keys(criteria))assert.equal(voyageIdentity({...criteria,[key]:null}),null);
 assert.equal(voyageIdentity({...criteria,portCode:'Rotterdam'}),null);
});
test('use the port arrival voyage, never a departure voyage or another port or vessel',()=>{
 const estimate=parse(data([row()]));
 assert.equal(estimate.eta,'2026-12-10');
 assert.equal(estimate.voyage,'0065W');assert.equal(estimate.port,'Rotterdam');
 assert.equal(estimate.source,'Tracking One · vaarschema');
 assert.equal(parse(data([row({arrival:{...row().arrival,voyageNumber:'0066W'}})])),null);
 assert.equal(parse(data([row({arrival:{...row().arrival,voyageNumber:'065W'}})])).match_type,'exact');
 assert.equal(parse(data([row({arrival:{...row().arrival,voyageNumber:'066W'},departure:{voyageNumber:'0065W'}})])),null);
 assert.equal(parse(data([row({location:{unLocode:'BEANR'}})])),null);
 assert.equal(parse(data([row({vessel:{name:'ONE ATLANTIC'}})])),null);
 assert.equal(parse(data([row()],{query:{UNLocationCode:'NLRTM',carrierCode:'OTHER'}})),null);
});
test('ambiguous calls, actual arrivals, stale and implausible dates do not become ETAs',()=>{
 const alt=row();alt.arrival.dateOnly='2026-12-11';alt.arrival.dateTime='2026-12-11T07:00:00+01:00';
 assert.equal(parse(data([row(),alt])),null);
 assert.equal(parse(data([row(),row({arrival:{...row().arrival,eventClassifierCode:'ACT'}})])),null);
 const older=data([row()]);older.carrierSchedules[0].fetchedAt='2026-12-02T08:30:00Z';
 assert.equal(parse(older),null);
 assert.equal(parse(data([row({arrival:{...row().arrival,dateOnly:'2026-12-32'}})])),null);
 const d=row();d.arrival.dateOnly='2026-12-03';d.arrival.dateTime=null;
 assert.equal(parse(data([d])),null);
});
test('no provider contact without configured key or complete details',async()=>{
 const never=()=>{throw new Error('No external call expected')};
 assert.equal((await lookupVoyageSchedule(criteria,null,never,now)).state,'not_configured');
 assert.equal((await lookupVoyageSchedule({...criteria,portCode:null},'test',never,now)).state,'needs_details');
});
test('uses one documented port-schedules call and no shipment identifiers',async()=>{
 const calls=[];
 const r=await lookupVoyageSchedule(criteria,'fake',async (u,init)=>{
  calls.push([u,init]);return Response.json(data([row()]));
 },now);
 assert.equal(r.state,'matched');assert.equal(calls.length,1);
 const [url,init]=calls[0];
 assert.equal(url.origin,'https://api.tracking.one');assert.equal(url.pathname,'/v1/schedules/ocean/port');
 assert.equal(url.searchParams.get('UNLocationCode'),'NLRTM');assert.equal(url.searchParams.get('carrierCode'),'ONEY');
 assert.ok(!url.searchParams.has('containerNumber')&&!url.searchParams.has('referenceNumber'));
 assert.equal(init.headers.Authorization,'Bearer fake');
 assert.equal((await lookupVoyageSchedule(criteria,'fake',async()=>new Response(null,{status:429}),now)).state,'unavailable');
 assert.equal((await lookupVoyageSchedule(criteria,'fake',async()=>Response.json(data([row()],{statusCode:'CARRIER_HAS_NO_DATA'})),now)).state,'no_match');
});
test('validated container data can supply the discharge port code',()=>{
 const number='ABCD1234567';
 const sample={metadata:{shipmentNumber:number},route:{pod:{location:{locode:'NLRTM',name:'Rotterdam'}}}};
 assert.equal(parseShipment(sample,number,number,'CT',now).tracking.pod_code,'NLRTM');
 assert.equal(parseShipment(sample,'OTHER000001',number,'CT',now).tracking,null);
});

test('ONE RECOMMENDATION 014W to Rotterdam 014E is only a labelled destination-voyage suggestion',()=>{
 const criteria={vessel:'ONE RECOMMENDATION',voyage:'014W',portCode:'NLRTM',carrier:'ONEY'};
 const r=row({vessel:{imo:9952713,name:'ONE RECOMMENDATION'},arrival:{voyageNumber:'014E',dateOnly:'2027-01-10',dateTime:'2027-01-10T19:00:00+01:00',eventClassifierCode:'EST'}});
 const estimate=parseVoyageSchedule(data([r]),voyageIdentity(criteria),now);
 assert.equal(estimate.eta,'2027-01-10');assert.equal(estimate.voyage,'014E');
 assert.equal(estimate.input_voyage,'014W');assert.equal(estimate.match_type,'direction_change');
 assert.equal(parseVoyageSchedule(data([r,{...r,arrival:{...r.arrival,dateOnly:'2027-01-11',dateTime:'2027-01-11T19:00:00+01:00'}}]),voyageIdentity(criteria),now),null);
 const exact={...r,arrival:{...r.arrival,voyageNumber:'0014W'}};
 assert.equal(parseVoyageSchedule(data([r,exact]),voyageIdentity(criteria),now).match_type,'exact');
 assert.equal(parseVoyageSchedule(data([r,{...exact,arrival:{...exact.arrival,eventClassifierCode:'ACT'}}]),voyageIdentity(criteria),now),null);
});
