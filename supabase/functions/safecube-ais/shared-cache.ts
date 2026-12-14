const maxAge=72*3600000;
const fallback=new Set(["no_ais","request_failed","credits_unknown","not_tracked","cache_miss"]);
const invalidate=new Set(["not_sailing","no_match","ambiguous_bl"]);
const norm=(x:unknown)=>typeof x==="string"?x.trim().toUpperCase().replace(/\s+/g," "):"";
type Candidate={
 id:string;container_number:string;bl_number?:string|null;vessel?:string|null;voyage_number?:string|null;
 carrier_override?:string|null;discharge_port_code?:string|null;
 tracking_snapshot?:{vessel?:string;carrier_code?:string;lookup_type?:string;lookup_reference?:string;pod_code?:string};
};
type Position={lat:number;lng:number;observedAt:string;vessel?:string;imo?:string|null;mmsi?:string|null;provider?:"Tracking One"|"Safecube";course?:number};
type Result={id:string;state:string;cached?:boolean}&Partial<Position>;
type Mutation={id:string;signature:string;action:"save"|"forget"|"read";position?:Position};
type Persist=(rows:Mutation[],checkedAt:string)=>Promise<Array<{container_id:string;signature:string;position:unknown}>>;
function usable(x:any,now:number):x is Position{
 const millis=typeof x?.observedAt==="string"?Date.parse(x.observedAt):NaN;
 return Number.isFinite(millis)&&now-millis<=maxAge&&millis<=now+300000&&
  Number.isFinite(x.lat)&&Math.abs(x.lat)<=90&&Number.isFinite(x.lng)&&Math.abs(x.lng)<=180&&(x.lat!==0||x.lng!==0);
}
function pick(p:Position):Position{
 return {lat:p.lat,lng:p.lng,observedAt:p.observedAt,vessel:typeof p.vessel==="string"?p.vessel.slice(0,120):"",
  imo:typeof p.imo==="string"&&/^\d{7}$/.test(p.imo)?p.imo:null,mmsi:typeof p.mmsi==="string"&&/^\d{9}$/.test(p.mmsi)?p.mmsi:null,
  ...(p.provider==="Tracking One"||p.provider==="Safecube"?{provider:p.provider}:{}),
  ...(typeof p.course==="number"&&p.course>=0&&p.course<360?{course:p.course}:{})};
}
async function identity(c:Candidate){
 const s=c.tracking_snapshot, vessel=norm(s?.vessel)||norm(c.vessel);
 if(!vessel)return null;
 const type=s?.lookup_type||"CT";
 const fields=[c.container_number,vessel,c.voyage_number,c.carrier_override,s?.carrier_code,type,
  type==="CT"?"":c.bl_number,type==="CT"?"":s?.lookup_reference,c.discharge_port_code,s?.pod_code];
 const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(fields.map(norm))));
 return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");
}
export async function resolveSharedPositions(candidates:Candidate[],results:Result[],persist:Persist,checkedAt:number,now=Date.now()){
 try{
  const byId=new Map(candidates.map(c=>[c.id,c]));
  const rows=(await Promise.all(results.map(async (r):Promise<Mutation|null>=>{
   const candidate=byId.get(r.id);
   if(!candidate)return null;
   const signature=await identity(candidate);
   if(!signature)return null;
   if(r.state==="position"&&usable(r,now))return {id:r.id,signature,action:"save",position:pick(r)};
   if(invalidate.has(r.state))return {id:r.id,signature,action:"forget"};
   return r.state==="position"||fallback.has(r.state)?{id:r.id,signature,action:"read"}:null;
  }))).filter((r):r is Mutation=>r!==null);
  if(!rows.length)return results;
  const identities=new Map(rows.map(r=>[r.id,r]));
  const stored=new Map((await persist(rows,new Date(checkedAt).toISOString())).map(r=>[r.container_id,r]));
  return results.map(r=>{
   const old=stored.get(r.id), row=identities.get(r.id);
   if(!old||!row||row.action==="forget"||old.signature!==row.signature||!usable(old.position,now))return r;
   if(!fallback.has(r.state)&&(r.state!=="position"||Date.parse(old.position.observedAt)<=Date.parse(r.observedAt||"")))return r;
   return {id:r.id,state:"position",...pick(old.position),cached:true};
  });
 }catch{return results;} // A database cache problem must not hide a valid provider response.
}
