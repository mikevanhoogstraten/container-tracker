const root="https://api.tracking.one";
const norm=(x:unknown)=>typeof x==="string"?x.trim().toUpperCase().replace(/\s+/g," "):"";
const ident=(x:unknown,len:number)=>typeof x==="string"||typeof x==="number"?/^[1-9]\d+$/.test(String(x))&&String(x).length===len?String(x):null:null;
type Candidate={id:string;vessel?:string|null;tracking_snapshot?:{vessel?:string|null}};
const day=86400000;
export function exactVesselImo(data:any,name:string){
 if(data?.success!==true||data.statusCode!=="OK"||!Array.isArray(data.vessels)||data.vessels.length>=10)return null;
 const matches=data.vessels.filter((v:any)=>norm(v?.name)===norm(name));
 return matches.length===1?ident(matches[0].imo,7):null;
}
export function measuredPosition(data:any,name:string,imo:string,now=Date.now()){
 if(data?.success!==true||data.statusCode!=="OK"||ident(data.vessel?.imo,7)!==imo||norm(data.vessel?.name)!==norm(name))return null;
 const p=data.position;
 if(p?.source!=="AIS"||typeof p?.dateTime!=="string"||!/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/i.test(p.dateTime))return null;
 const ts=Date.parse(p.dateTime),lat=p.coordinates?.lat,lng=p.coordinates?.lng;
 if(!Number.isFinite(ts)||ts<now-3*day||ts>now+300000||
    !Number.isFinite(lat)||Math.abs(lat)>90||!Number.isFinite(lng)||Math.abs(lng)>180||(lat===0&&lng===0))return null;
 const course=typeof p.course==="number"&&p.course>=0&&p.course<360&&p.speed>=0.5?p.course:null;
 return {state:"position",lat,lng,observedAt:new Date(ts).toISOString(),vessel:data.vessel.name.trim().slice(0,120),imo,mmsi:ident(data.vessel.mmsi,9),
  provider:"Tracking One" as const,...(course!==null?{course}:{})};
}

export async function collectTrackingOne(candidates:Candidate[],key:string,request:typeof fetch=fetch,outerSignal?:AbortSignal,now=Date.now()){
 type Position=NonNullable<ReturnType<typeof measuredPosition>>;
 const byName=new Map<string,Position|null>(), byId=new Map<string,Position>();
 if(!key)return byId;
 const names=[...new Set(candidates.map(c=>norm(c.tracking_snapshot?.vessel)||norm(c.vessel)).filter(n=>n.length>=3&&n.length<=120))];
 const budget=AbortSignal.timeout(14000);
 const signal=outerSignal?AbortSignal.any([budget,outerSignal]):budget;
 let index=0, stop=false;
 async function get(path:string,values:Record<string,string>){
  signal.throwIfAborted();
  const url=new URL(path,root);
  url.search=new URLSearchParams(values).toString();
  const r=await request(url,{headers:{Authorization:"Bearer "+key,Accept:"application/json"},redirect:"error",signal});
  if([401,402,403,429].includes(r.status))stop=true;
  return r.ok?await r.json():null;
 }
 async function worker(){
  while(!stop&&!signal.aborted&&index<names.length){
   const n=names[index++];
   try{
    const imo=exactVesselImo(await get("/v1/vessels/search",{vesselName:n,limit:"10"}),n);
    if(!imo||stop)continue;
    byName.set(n,measuredPosition(await get("/v1/vessels/position",{vesselIMONumber:imo}),n,imo,now));
   }catch{/* Fall back for this vessel. */}
  }
 }
 await Promise.all(Array.from({length:Math.min(3,names.length)},worker));
 for(const c of candidates){const row=byName.get(norm(c.tracking_snapshot?.vessel)||norm(c.vessel));if(row)byId.set(c.id,row);}
 return byId;
}
