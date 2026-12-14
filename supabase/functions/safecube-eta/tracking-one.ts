import {lookupEta, type Tracking} from "./shipment-lookup.ts";
type PrimaryInput={container:string; port?:string|null; sealine?:string|null};
const clean=(s:unknown)=>typeof s==="string"&&s.trim()?s.trim().slice(0,200):null;
const portCode=(p:unknown)=>typeof p==="string"&&/^[A-Z]{2}[A-Z2-9]{3}$/.test(p)?p:null;
function arrivalDay(value:unknown){
 if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})?)?$/.test(value)||!Number.isFinite(Date.parse(value)))return null;
 const day=value.slice(0,10);
 return new Date(day).toISOString().slice(0,10)===day?day:null;
}
export function readTrackingOne(data:any,input:PrimaryInput,now=Date.now()):Tracking|null{
 if(data?.success!==true||data.status!=="OK")return null;
 const s=data.shipment;
 if(s?.type!=="CONTAINER"||s.referenceNumber!==input.container||s.references?.containerNumber!==input.container||s.status==="CANCELLED")return null;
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
 const transport=a.transport;
 return {source:"Tracking One",lookup_type:"CT",eta:a.isActual?null:day,status:a.isActual?"DELIVERED":s.status==="IN_TRANSIT"?"IN_TRANSIT":s.status==="PLANNED"?"PLANNED":null,
  carrier:clean(s.carrier?.name),carrier_code:code,pod:clean(pod.location.name),pod_code:port,pol:clean(s.route?.portOfLoading?.location?.name),
  vessel:transport?.mode==="VESSEL"?clean(transport.name):null,provider_updated_at:clean(s.updatedAt),retrieved_at:new Date(now).toISOString()};
}

export async function lookupProviders(input:PrimaryInput & {primaryKey?:string; backupKey?:string; reference?:string|null; signal?:AbortSignal},
 {primary=fetch,backup}: {primary?:typeof fetch;backup:()=>typeof fetch}){
 let primaryFailed=false;
 if(input.primaryKey){
  try{
   const url=new URL("https://api.tracking.one/v1/shipments/ocean");
   url.search=new URLSearchParams({referenceNumber:input.container,referenceType:"CONTAINER",routeDetails:"false"}).toString();
   if(input.sealine)url.searchParams.set("carrierCode",input.sealine);
   const deadline=AbortSignal.timeout(20000);
   const signal=input.signal?AbortSignal.any([deadline,input.signal]):deadline;
   const response=await primary(url,{headers:{Authorization:"Bearer "+input.primaryKey,Accept:"application/json"},redirect:"error",signal});
   if(!response.ok)primaryFailed=true;
   else{
    const payload=await response.json();
    const tracking=readTrackingOne(payload,input);
    if(tracking)return {tracking,source:"Tracking One",reason:tracking.eta?"found":"already_arrived",attempted:["CT"],usableReference:!!input.reference,mayLookUpReference:false};
    primaryFailed=["CARRIER_UNDER_MAINTENANCE","CARRIER_NO_RESPONSE","INTERNAL_SERVER_ERROR"].includes(payload?.status);
   }
  }catch{primaryFailed=true;}
 }
 if(!input.backupKey||input.signal?.aborted)return {tracking:null,source:"Tracking One",reason:primaryFailed||!input.primaryKey?"request_failed":"no_data",attempted:[],usableReference:false,mayLookUpReference:false};
 const result=await lookupEta({container:input.container,reference:input.reference,sealine:input.sealine,apiKey:input.backupKey,expectedPort:input.port},backup());
 return {...result,source:"Safecube",tracking:result.tracking?{...result.tracking,source:"Safecube"}:null};
}
