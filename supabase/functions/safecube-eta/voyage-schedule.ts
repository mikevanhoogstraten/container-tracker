const source="Tracking One · vaarschema";
type Identity={vessel:string;voyage:string;portCode:string;carrier:string};
type RawInput={vessel?:unknown;voyage?:unknown;portCode?:unknown;carrier?:unknown};
const norm=(value:unknown)=>typeof value==="string"?value.trim().toUpperCase():"";
const ship=(value:unknown)=>norm(value).replace(/\s+/g," ");
// These aliases are only suggestions for the destination leg, not a way to
// assert that a container moved to another voyage.
const voyageParts=(value:string)=>/^(0*\d{1,12})([EWNS])$/.exec(value);
const normalizedNumber=(value:string)=>value.replace(/^0+(?=\d)/,"");
function classifyVoyage(expected:string,reported:string){
 if(expected===reported)return "exact";
 const a=voyageParts(expected),b=voyageParts(reported);
 if(!a||!b||normalizedNumber(a[1])!==normalizedNumber(b[1]))return null;
 if(a[2]===b[2])return "exact"; // Same carrier voyage with a different numeric padding.
 return ["EW","WE","NS","SN"].includes(a[2]+b[2])?"direction_change":null;
}

const str=(value:unknown)=>typeof value==="string"?value.trim().slice(0,160):"";
const day=86400000;
const dateOnly=(x:unknown)=>{
 if(typeof x!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(x))return null;
 const n=Date.parse(x+"T00:00:00Z");
 return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===x?x:null;
};
const stamp=(x:unknown)=>{
 if(typeof x!=="string"||!/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/i.test(x))return null;
 return Number.isFinite(Date.parse(x))?x:null;
};
const today=(now:number)=>new Date(now).toISOString().slice(0,10);
function localToday(now:number,zone:unknown){
 if(typeof zone==="string"){
  try{
   const parts=new Intl.DateTimeFormat("en",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now);
   return ["year","month","day"].map(type=>parts.find(p=>p.type===type)?.value).join("-");
  }catch{/* Fall back to UTC for an unknown zone. */}
 }
 return today(now);
}
export function voyageIdentity(input:RawInput):Identity|null{
 const vessel=ship(input.vessel),voyage=norm(input.voyage),portCode=norm(input.portCode),carrier=norm(input.carrier);
 if(!vessel||vessel.length>150||!/[A-Z0-9]/.test(vessel)||! /^[A-Z0-9][A-Z0-9./_-]{0,39}$/.test(voyage)
   ||! /^[A-Z]{2}[A-Z2-9]{3}$/.test(portCode)||! /^[A-Z0-9]{4}$/.test(carrier))return null;
 return {vessel,voyage,portCode,carrier};
}
export function parseVoyageSchedule(payload:any,input:Identity,now=Date.now()){
 if(!["OK","PARTIAL_RESULT"].includes(payload?.statusCode)||norm(payload?.query?.UNLocationCode)!==input.portCode
    ||norm(payload?.query?.carrierCode)!==input.carrier||!Array.isArray(payload?.carrierSchedules))return null;
 const estimates:{eta:string;datetime:string|null;imo:string;port:string;checked_at:string;
  provider_fetched_at:string;source:string;vessel:string;input_voyage:string;voyage:string;port_code:string;
  carrier_code:string;classifier:string;match_type:string}[]=[];
 let exactPortCall=false;
 for(const carrier of payload.carrierSchedules){
  if(norm(carrier?.carrier?.code)!==input.carrier||!Array.isArray(carrier?.portCalls))continue;
  const fetched=stamp(carrier.fetchedAt);
  if(!fetched||now-Date.parse(fetched)>day||Date.parse(fetched)>now+5*60000)continue;
  for(const entry of carrier.portCalls){
   const arrival=entry?.arrival;
   if(ship(entry?.vessel?.name)!==input.vessel||norm(entry?.location?.unLocode)!==input.portCode)continue;
   const vesselVoyage=norm(arrival?.voyageNumber),kind=classifyVoyage(input.voyage,vesselVoyage);
   if(!kind)continue;
   if(kind==="exact")exactPortCall=true;
   if(arrival.eventClassifierCode==="ACT"){if(kind==="exact")return null;continue;}
   const eta=dateOnly(arrival.dateOnly);
   if(!["EST","PLN"].includes(arrival.eventClassifierCode)||!eta)continue;
   const datetime=stamp(arrival.dateTime);
   if((arrival.dateTime&&!datetime)||(datetime&&datetime.slice(0,10)!==eta))continue;
   if(datetime?Date.parse(datetime)<now:eta<localToday(now,entry?.location?.timeZone))continue;
   estimates.push({eta,datetime,imo:String(entry?.vessel?.imo||""),port:str(entry?.location?.name)||input.portCode,
     checked_at:new Date(now).toISOString(),provider_fetched_at:fetched,source,
     vessel:input.vessel,input_voyage:input.voyage,voyage:vesselVoyage,port_code:input.portCode,carrier_code:input.carrier,
     classifier:arrival.eventClassifierCode,match_type:kind});
  }
 }
 const matches=estimates.filter(x=>x.match_type===(exactPortCall?"exact":"direction_change"));
 if(!matches.length)return null;
 const found=matches[0];
 return matches.every(x=>x.eta===found.eta&&x.datetime===found.datetime&&x.imo===found.imo
  &&classifyVoyage(found.voyage,x.voyage)==="exact")?found:null;
}
export async function lookupVoyageSchedule(input:RawInput,key:string|null,request:typeof fetch=fetch,now=Date.now()){
 if(!key)return {state:"not_configured" as const};
 const identity=voyageIdentity(input);
 if(!identity)return {state:"needs_details" as const};
 const params=new URLSearchParams({UNLocationCode:identity.portCode,carrierCode:identity.carrier,startDate:today(now),endDate:today(now+60*day)});
 try{
  const response=await request(new URL("https://api.tracking.one/v1/schedules/ocean/port?"+params.toString()),{
    headers:{Authorization:"Bearer "+key,Accept:"application/json"},signal:AbortSignal.timeout(60000)});
  if(!response.ok)return {state:"unavailable" as const};
  const data=await response.json();
  if(!["OK","PARTIAL_RESULT","CARRIER_HAS_NO_DATA","PORT_NOT_FOUND","CARRIER_SCHEDULE_TYPE_NOT_AVAILABLE"].includes(data?.statusCode))return {state:"unavailable" as const};
  const schedule=parseVoyageSchedule(data,identity,now);
  return schedule?{state:"matched" as const,schedule}:{state:"no_match" as const};
 }catch{return {state:"unavailable" as const};}
}
