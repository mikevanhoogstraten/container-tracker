export type LookupType = "CT" | "BL" | "BK";
export type Tracking = {
 source?:"Safecube"|"Tracking One";
 vessel:string|null; carrier:string|null; carrier_code:string|null; pol:string|null; pod:string|null; pod_code:string|null;
 status:string|null; eta:string|null; provider_updated_at:string|null; retrieved_at:string;
 lookup_type:LookupType; lookup_reference?:string;
};
type LookupResult = {tracking:Tracking|null; reason:string; retry:boolean};
const norm=(x:unknown)=>typeof x==="string"?x.trim().toUpperCase():"";
const clean=(x:unknown)=>typeof x==="string"&&x.trim()?x.trim().slice(0,200):null;
const date=(x:unknown)=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}T/.test(x)&&Number.isFinite(Date.parse(x))?x.slice(0,10):null;
const validReference=/^[A-Z0-9][A-Z0-9 ./_-]{2,99}$/;
const noMatch={tracking:null,reason:"no_match",retry:true};

export const lookupLabel=(type:LookupType)=>type==="BK"?"boekingsnummer":type==="BL"?"B/L-nummer":"containernummer";

export function parseShipment(data:any,container:string,number:string,type:LookupType,now=Date.now()):LookupResult{
 const pod=data?.route?.pod;
 const containers=Array.isArray(data?.containers)?data.containers:[];
 const matching=containers.filter((x:any)=>norm(x?.number)===container);
 const matched=matching[0];
 const reportedNumber=norm(data?.metadata?.shipmentNumber),reportedType=norm(data?.metadata?.shipmentType);
 if(type==="CT"){
  if(matching.length>1||(containers.length&&!matched)||(reportedNumber!==container&&!matched))return noMatch;
 }else if(matching.length!==1||reportedNumber!==number||(reportedType&&reportedType!==type&&reportedType!=="DC")){
  return noMatch;
 }
 const multi=type!=="CT"&&containers.length>1;
 const arrived=norm(matched?.status)==="DELIVERED"||(!multi&&(norm(data?.metadata?.shippingStatus)==="DELIVERED"||pod?.actual===true));
 const events=Array.isArray(matched?.events)?matched.events:[];
 const vesselEvents=events.filter((e:any)=>e?.isActual===true&&clean(e?.vessel?.name)&&date(e?.date)&&Date.parse(e.date)<=now).sort((a:any,b:any)=>Date.parse(b.date)-Date.parse(a.date));
 const vessel=clean(vesselEvents[0]?.vessel?.name)||(!multi&&Array.isArray(data?.vessels)&&data.vessels.length===1?clean(data.vessels[0]?.name):null);
 const podCode=norm(pod?.location?.locode),podName=norm(pod?.location?.name);
 const arrivals=events.filter((e:any)=>e?.eventCode==="ARRI"&&e?.routeType==="SEA"&&date(e?.date)&&(podCode?norm(e?.location?.locode)===podCode:podName&&norm(e?.location?.name)===podName));
 const actualArrival=arrived||arrivals.some((e:any)=>e.isActual===true);
 const estimates=[...new Set<string>(arrivals.filter((e:any)=>e.isActual===false).map((e:any)=>date(e.date)))];
 // For a shared document, take only this container's unambiguous destination event.
 const eta=actualArrival?null:multi?(estimates.length===1?estimates[0]:null):pod?.actual===false?date(pod.date):null;
 const tracking:Tracking={vessel,carrier:clean(data?.metadata?.sealineName),carrier_code:clean(data?.metadata?.sealine),
  pol:clean(data?.route?.pol?.location?.name),pod:clean(pod?.location?.name),pod_code:/^[A-Z]{2}[A-Z2-9]{3}$/.test(podCode)?podCode:null,
  status:actualArrival?"DELIVERED":clean(matched?.status)||(!multi?clean(data?.metadata?.shippingStatus):null),eta,
  provider_updated_at:clean(data?.metadata?.updatedAt),retrieved_at:new Date(now).toISOString(),
  lookup_type:type,...(type==="CT"?{}:{lookup_reference:number})};
 const usable=Object.entries(tracking).some(([k,v])=>!["retrieved_at","provider_updated_at","lookup_type","lookup_reference"].includes(k)&&v);
 return {tracking:usable?tracking:null,reason:actualArrival?"already_arrived":usable?"partial":"no_data",retry:!actualArrival};
}

export async function lookupEta(input:{container:string; reference?:string|null; apiKey:string; sealine?:string|null; expectedPort?:string|null},request:typeof fetch=fetch){
 const external=norm(input.reference);
 const usableReference=validReference.test(external);
 const types:LookupType[]=usableReference?["CT","BL","BK"]:["CT"];
 const attempted:LookupType[]=[];
 let tracking:Tracking|null=null,reason="no_data",mayLookUpReference=false;
 const deadline=Date.now()+55000;
 for(const type of types){
  const number=type==="CT"?input.container:external;
  const endpoint=new URL("https://api.sinay.ai/container-tracking/api/v2/shipment");
  endpoint.search=new URLSearchParams({shipmentNumber:number,shipmentType:type,route:"false",ais:"false"}).toString();
  if(input.sealine)endpoint.searchParams.set("sealine",input.sealine);
  const remaining=deadline-Date.now();
  if(remaining<=0){reason="request_failed";break;}
  attempted.push(type);
  let result:LookupResult;
  try{
   const response=await request(endpoint,{headers:{API_KEY:input.apiKey,accept:"application/json"}});
   if(!response.ok){
    if(response.status===404){result={tracking:null,reason:"not_found",retry:true};}
    else if(type==="BL"&&response.status===400){result={tracking:null,reason:"format_not_accepted",retry:true};}
    else{result={tracking:null,reason:"HTTP "+response.status,retry:false};}
   }else{
     result=parseShipment(await response.json(),input.container,number,type);
     if(input.expectedPort&&result.tracking?.pod_code!==input.expectedPort&&(result.tracking?.eta||result.reason==="already_arrived")) result=noMatch;
    }
  }catch(error){result={tracking:null,reason:error instanceof Error&&error.name==="TimeoutError"?"timeout":"request_failed",retry:false};}
  reason=result.reason;
  if(type==="CT")mayLookUpReference=result.retry;
  if(result.tracking?.eta||(!tracking&&result.tracking)||reason==="already_arrived")tracking=result.tracking;
  if(tracking?.eta||!result.retry)break;
 }
 return {tracking,reason,attempted,usableReference,mayLookUpReference};
}
