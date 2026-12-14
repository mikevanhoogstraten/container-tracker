import {fetchShipEta,scheduleIdentity} from "./ship-eta.ts";
import {lookupEta, type Tracking, type LookupType} from "./shipment-lookup.ts";
type PrimaryInput={container:string; port?:string|null; sealine?:string|null};
const clean=(s:unknown)=>typeof s==="string"&&s.trim()?s.trim().slice(0,200):null;
const portCode=(p:unknown)=>typeof p==="string"&&/^[A-Z]{2}[A-Z2-9]{3}$/.test(p)?p:null;
function arrivalDay(value:unknown){
 if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})?)?$/.test(value)||!Number.isFinite(Date.parse(value)))return null;
 const day=value.slice(0,10);
 return new Date(day).toISOString().slice(0,10)===day?day:null;
}
export function readTrackingOne(data:any,input:PrimaryInput,now=Date.now(),type:LookupType="CT",reference=input.container):Tracking|null{
 if(data?.success!==true||data.status!=="OK")return null;
 const s=data.shipment;
 const apiType={CT:"CONTAINER",BL:"BL",BK:"BOOKING"}[type];
 const norm=(x:unknown)=>typeof x==="string"?x.trim().toUpperCase():"";
 if(s?.type!==apiType||norm(s.referenceNumber)!==reference||s.status==="CANCELLED")return null;
 if(type==="CT"){
  if(norm(s.references?.containerNumber)!==input.container)return null;
 }else{
  const supplied=norm(type==="BL"?s.references?.blNumber:s.references?.bookingNumber);
  // A document-wide ETA is safe only when the document contains exactly this one container.
  if((supplied&&supplied!==reference)||!Array.isArray(s.containers)||s.containers.length!==1||
    norm(s.containers[0]?.number)!==input.container)return null;
 }
 const code=clean(s.carrier?.code);
 if(input.sealine&&code!==input.sealine)return null;
 const pod=s.route?.portOfDischarge;
 const port=portCode(pod?.location?.unLocode);
 if(!port||port!==(portCode(input.port)||"NLRTM"))return null;
 const a=pod.arrival;
 // Do not substitute predictedDate, an AIS ETA, or a stop at a transshipment port.
 const day=arrivalDay(a?.date);
 if(!day||typeof a.isActual!=="boolean"||(!a.isActual&&s.status==="DELIVERED"))return null;
 if(a.isActual&&day>new Date(now+14*3600000).toISOString().slice(0,10))return null;
 // Only use a vessel explicitly tied to this container's discharge-port arrival.
 const vesselName=(t:any)=>t?.mode==="VESSEL"?clean(t.name):null;
 const matching=Array.isArray(s.containers)?s.containers.filter((c:any)=>norm(c?.number)===input.container):[];
 const events=matching.length===1&&Array.isArray(matching[0].events)?matching[0].events:[];
 const eventNames=[...new Set<string>(events.filter((e:any)=>e.eventTypeCode==="ARRI"&&
  e.isActual===a.isActual&&portCode(e.location?.unLocode)===port&&arrivalDay(e.date)===day)
  .map((e:any)=>vesselName(e.transport)).filter(Boolean))];
 const vessel=vesselName(a.transport)||(eventNames.length===1?eventNames[0]:null);
 return {source:"Tracking One",lookup_type:type,...(type==="CT"?{}:{lookup_reference:reference}),eta:a.isActual?null:day,status:a.isActual?"DELIVERED":s.status==="IN_TRANSIT"?"IN_TRANSIT":s.status==="PLANNED"?"PLANNED":null,
  carrier:clean(s.carrier?.name),carrier_code:code,pod:clean(pod.location.name),pod_code:port,pol:clean(s.route?.portOfLoading?.location?.name),
  vessel,provider_updated_at:clean(s.updatedAt),retrieved_at:new Date(now).toISOString()};
}

export async function lookupProviders(input:PrimaryInput & {
 primaryKey?:string; backupKey?:string; reference?:string|null; signal?:AbortSignal;
 ship?:{vessel?:unknown;voyage?:unknown;portCode?:unknown;carrier?:unknown}; preserveCarrierEta?:boolean;
}, {primary=fetch,backup}: {primary?:typeof fetch;backup:()=>typeof fetch}){
 let primaryFailed=false;
 const reference=typeof input.reference==="string"?input.reference.trim().toUpperCase():"";
 const usableReference=/^[A-Z0-9][A-Z0-9 ./_-]{2,99}$/.test(reference);
 const tried:LookupType[]=[];
 const timeout=AbortSignal.timeout(20000);
 const signal=input.signal?AbortSignal.any([timeout,input.signal]):timeout;
 if(input.primaryKey){
  const kinds:LookupType[]=usableReference?["CT","BL","BK"]:["CT"];
  for(const kind of kinds){
   if(signal.aborted)break;
   tried.push(kind);
   try{
    const number=kind==="CT"?input.container:reference;
    const url=new URL("https://api.tracking.one/v1/shipments/ocean");
    url.search=new URLSearchParams({referenceNumber:number,referenceType:{CT:"CONTAINER",BL:"BL",BK:"BOOKING"}[kind],routeDetails:"false"}).toString();
    if(input.sealine)url.searchParams.set("carrierCode",input.sealine);
    const response=await primary(url,{headers:{Authorization:"Bearer "+input.primaryKey,Accept:"application/json"},redirect:"error",signal});
    if(!response.ok){
     if(![400,404,422].includes(response.status)){primaryFailed=true;break;}
     continue;
    }
    const p=await response.json();
    const tracking=readTrackingOne(p,input,Date.now(),kind,number);
    if(tracking)return {tracking,source:"Tracking One",reason:tracking.eta?"found":"already_arrived",attempted:tried,usableReference,mayLookUpReference:false,schedule:null,promoted:false};
    if(["CARRIER_UNDER_MAINTENANCE","CARRIER_NO_RESPONSE","INTERNAL_SERVER_ERROR"].includes(p?.status)){primaryFailed=true;break;}
   }catch{primaryFailed=true;break;}
  }
 }
 const identity=input.ship&&scheduleIdentity(input.ship);
 const schedule=identity&&input.primaryKey&&!input.signal?.aborted
  ?await fetchShipEta(input.ship!,input.primaryKey,primary,input.signal):null;
 if(schedule&&identity&&identity.one&&!input.preserveCarrierEta)
  return {tracking:null,source:"Tracking One · ONE-vaarschema",reason:"schedule_promoted",attempted:tried,usableReference,mayLookUpReference:false,schedule,promoted:true};
 if(!input.backupKey||input.signal?.aborted)return {tracking:null,source:"Tracking One",reason:primaryFailed||!input.primaryKey?"request_failed":"no_data",attempted:tried,usableReference,mayLookUpReference:false,schedule,promoted:false};
 const result=await lookupEta({container:input.container,reference:input.reference,sealine:input.sealine,apiKey:input.backupKey,expectedPort:input.port},backup());
 return {...result,source:"Safecube",tracking:result.tracking?{...result.tracking,source:"Safecube"}:null,schedule,promoted:false};
}
