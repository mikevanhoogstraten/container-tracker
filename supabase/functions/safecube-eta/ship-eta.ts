const day=86400000;
export function normalizedShip(value:unknown){
 return typeof value==="string"?value.trim().toUpperCase().replace(/\s+/g," "):"";
}
const norm=(x:unknown)=>typeof x==="string"?x.trim().toUpperCase():"";
const isImo=(x:unknown)=>/^[1-9]\d{6}$/.test(String(x??""));
const dayOf=(n:number)=>new Date(n).toISOString().slice(0,10);
const stamp=(x:unknown)=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/i.test(x)&&Number.isFinite(Date.parse(x))?x:null;
const dateOnly=(x:unknown)=>{if(typeof x!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(x))return null;const t=Date.parse(x);return Number.isFinite(t)&&dayOf(t)===x?x:null;};
const voyage=(x:unknown)=>norm(x).replace(/^0+(?=\d)/,"");
type Raw={vessel?:unknown;voyage?:unknown;portCode?:unknown;carrier?:unknown};
type Identity={vessel:string;voyage:string;portCode:string;carrier:string;one:boolean};
export function scheduleIdentity(input:Raw):Identity|null{
 const vessel=normalizedShip(input.vessel), portCode=norm(input.portCode)||"NLRTM", trip=norm(input.voyage);
 const one=/^ONE [A-Z0-9][A-Z0-9 .&'/-]+$/.test(vessel);
 const carrier=one?"ONEY":norm(input.carrier);
 if(!vessel||vessel.length>120||!/[A-Z0-9]/.test(vessel)||! /^[A-Z0-9]{4}$/.test(carrier)||
  portCode!=="NLRTM"||(trip&&!/^[A-Z0-9][A-Z0-9./_-]{0,39}$/.test(trip)))return null;
 return {vessel,voyage:trip,portCode,carrier,one};
}
export function findImo(payload:any,identity:Identity){
 if(payload?.success!==true||payload.statusCode!=="OK"||!Array.isArray(payload.vessels)||payload.vessels.length>=10)return null;
 const matches=payload.vessels.filter((v:any)=>normalizedShip(v?.name)===identity.vessel);
 return matches.length===1&&isImo(matches[0].imo)?String(matches[0].imo):null;
}
export function parseShipEta(payload:any,identity:Identity,imo:string,now=Date.now()){
 if(payload?.success!==true||!["OK","PARTIAL_RESULT"].includes(payload.statusCode)||String(payload.query?.vesselIMONumber)!==imo||
    norm(payload.query?.carrierCode)!==identity.carrier||!Array.isArray(payload.carrierSchedules))return null;
 const options=[];
 const currentDay=dayOf(now);
 for(const carrier of payload.carrierSchedules){
  if(norm(carrier?.carrier?.code)!==identity.carrier||!Array.isArray(carrier.portCalls))continue;
  const fetched=stamp(carrier.fetchedAt);
  if(!fetched||now-Date.parse(fetched)>day||Date.parse(fetched)>now+300000)continue;
  for(const entry of carrier.portCalls){
   if(String(entry?.vessel?.imo)!==imo||normalizedShip(entry?.vessel?.name)!==identity.vessel||
      norm(entry?.location?.unLocode)!==identity.portCode)continue;
   const a=entry.arrival,arrivingVoyage=norm(a?.voyageNumber),datetime=stamp(a?.dateTime);
   if(a?.eventClassifierCode==="ACT"&&identity.voyage&&arrivingVoyage&&voyage(arrivingVoyage)===voyage(identity.voyage))return null;
   if(!["EST","PLN"].includes(a?.eventClassifierCode))continue;
   const eta=dateOnly(a.dateOnly??datetime?.slice(0,10));
   if(!eta||(a.dateTime&&!datetime)||(datetime&&datetime.slice(0,10)!==eta)||
      (datetime?Date.parse(datetime)<now:eta<currentDay)||eta>dayOf(now+60*day))continue;
   options.push({eta,datetime,imo,port:"Rotterdam",checked_at:new Date(now).toISOString(),provider_fetched_at:fetched,
    source:"Tracking One · vaarschema",vessel:identity.vessel,input_voyage:identity.voyage,voyage:arrivingVoyage,
    port_code:identity.portCode,carrier_code:identity.carrier,classifier:String(a.eventClassifierCode),
    match_type:arrivingVoyage&&identity.voyage?"exact":"unique_port_call"});
  }
 }
 const exact=identity.voyage?options.filter(x=>x.voyage&&voyage(x.voyage)===voyage(identity.voyage)):[];
 // A leg departing Rotterdam is never used to infer the arriving voyage.
 // If no arriving voyage matches, accept a sole port call with missing arrival voyage only.
 const pool=exact.length?exact:identity.voyage?options.filter(x=>!x.voyage):options;
 if(!pool.length||(!exact.length&&identity.voyage&&options.some(x=>x.voyage)))return null;
 const result=pool[0];
 return pool.every(x=>x.eta===result.eta&&x.datetime===result.datetime&&voyage(x.voyage)===voyage(result.voyage))?result:null;
}
export async function fetchShipEta(input:Raw,key:string|undefined,request:typeof fetch=fetch,outerSignal?:AbortSignal,now=Date.now()){
 const identity=scheduleIdentity(input);
 if(!key||!identity)return null;
 const timeout=AbortSignal.timeout(14000);
 const signal=outerSignal?AbortSignal.any([timeout,outerSignal]):timeout;
 async function get(path:string,params:Record<string,string>){
  const u=new URL(path,"https://api.tracking.one");u.search=new URLSearchParams(params).toString();
  const r=await request(u,{headers:{Authorization:"Bearer "+key,Accept:"application/json"},redirect:"error",signal});
  return r.ok?await r.json():null;
 }
 try{
  const imo=findImo(await get("/v1/vessels/search",{vesselName:identity.vessel,limit:"10"}),identity);
  if(!imo)return null;
  const data=await get("/v1/schedules/ocean/vessel",{vesselIMONumber:imo,carrierCode:identity.carrier,startDate:dayOf(now),endDate:dayOf(now+60*day)});
  return parseShipEta(data,identity,imo,now);
 }catch{return null;}
}
