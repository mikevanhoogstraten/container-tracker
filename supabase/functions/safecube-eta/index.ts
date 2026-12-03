import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {createClient} from "npm:@supabase/supabase-js@2.49.0";
const origin="https://mikevanhoogstraten.github.io";
const cors={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin","Cache-Control":"no-store"};
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:cors});

Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST")return reply({message:"POST required"},405);
 const token=req.headers.get("Authorization")?.replace(/^Bearer\s+/i,"")||"";
 if(!token)return reply({message:"Unauthorized"},401);
 const url=Deno.env.get("SUPABASE_URL")!,key=Deno.env.get("SUPABASE_ANON_KEY")!;
 const db=createClient(url,key,{global:{headers:{Authorization:"Bearer "+token}},auth:{persistSession:false}});
 const {data:{user},error:authError}=await db.auth.getUser(token);
 if(authError||!user)return reply({message:"Unauthorized"},401);
 const approved=await db.rpc("is_app_user");
 if(approved.error||approved.data!==true)return reply({message:"Forbidden"},403);
 let body:any;try{body=await req.json();}catch{return reply({message:"Invalid request"},400);}
 if(body?.action==="sealines"){
  const apiKey=Deno.env.get("SAFECUBE_API_KEY")?.trim();
  if(!apiKey)return reply({message:"Safecube nog niet geconfigureerd."},503);
  try{
   const r=await fetch("https://api.sinay.ai/container-tracking/api/v2/sealines",{headers:{API_KEY:apiKey,accept:"application/json"},signal:AbortSignal.timeout(15000)});
   if(!r.ok)return reply({message:"Rederijlijst niet beschikbaar."},503);
   const payload=await r.json();
   if(!Array.isArray(payload?.sealines))return reply({message:"Rederijlijst niet beschikbaar."},503);
   const sealines=payload.sealines.filter((x:any)=>x?.active===true&&x?.activeTypes?.ct===true&&x?.maintenance!==true&&typeof x.name==="string"&&Array.isArray(x.scacCodes)).map((x:any)=>({name:x.name.slice(0,200),codes:x.scacCodes.filter((v:any)=>typeof v==="string"&&/^[A-Z0-9]{4}$/.test(v)),prefixes:Array.isArray(x.prefixes)?x.prefixes.filter((v:any)=>typeof v==="string"&&/^[A-Z]{3,4}$/.test(v)):[]}));
   return reply({sealines});
  }catch{return reply({message:"Rederijlijst niet beschikbaar."},503);}
 }
 const id=body?.containerId,readLastCheck=body?.action==="last_check";
 if(body?.manual!==true&&!readLastCheck)return reply({message:"Gebruik de handmatige trackingknop."},400);
 if(typeof id!=="string"||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return reply({message:"Invalid container"},400);
 const {data:c,error}=await db.from("containers").select("id,container_number,eta,vessel,archived,created_at,tracking_snapshot,carrier_override,bl_number").eq("id",id).single();
 if(error||!c)return reply({message:"Container not found"},404);
 if(readLastCheck){
  const serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!serviceKey)return reply({message:"Laatste controle niet beschikbaar."},503);
  // Only after the caller has read the specific container under its own RLS policies.
  const admin=createClient(url,serviceKey,{auth:{persistSession:false}});
  const check=await admin.from("safecube_manual_requests").select("attempted_at,outcome").eq("container_id",id).maybeSingle();
  if(check.error)return reply({message:"Laatste controle niet beschikbaar."},503);
  return reply({last_check:check.data??null});
 }
 if(c.archived)return reply({message:"Deze container is gearchiveerd."});
 const codes:Record<string,string>={MSC:"MSCU",MAERSK:"MAEU",CMACGM:"CMDU",HAPAG:"HLCU",OOCL:"OOLU",COSCO:"COSU",EVERGREEN:"EGLV",ONE:"ONEY",YANGMING:"YMLU",HMM:"HDMU",ZIM:"ZIMU",PIL:"PCIU",WANHAI:"WHLC"};
 const sealine=Object.hasOwn(codes,c.carrier_override)?codes[c.carrier_override]:typeof c.carrier_override==="string"&&/^SCAC:[A-Z0-9]{4}$/.test(c.carrier_override)?c.carrier_override.slice(5):null;

 const n=String(c.container_number).trim().toUpperCase();
 if(!/^[A-Z]{4}[0-9]{7}$/.test(n))return reply({message:"Containernummer niet geschikt voor automatische tracking."});
 const apiKey=Deno.env.get("SAFECUBE_API_KEY")?.trim();
 const serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!apiKey||!serviceKey)return reply({message:"Safecube nog niet geconfigureerd."},503);
 const admin=createClient(url,serviceKey,{auth:{persistSession:false}});
 // Atomic per-container cooldown, not a limit on the number of containers.
 const claimTime=new Date().toISOString();
 const created=await admin.from("safecube_manual_requests").insert({container_id:id,attempted_at:claimTime,outcome:"pending"});
 if(created.error){
  if(created.error.code!=="23505")return reply({message:"Trackingaanvraag kon niet worden geregistreerd."},503);
  const claim=await admin.from("safecube_manual_requests").update({attempted_at:claimTime,outcome:"pending"}).eq("container_id",id).lt("attempted_at",new Date(Date.now()-60000).toISOString()).select("container_id").maybeSingle();
  if(claim.error)return reply({message:"Trackingaanvraag kon niet worden geregistreerd."},503);
  if(!claim.data)return reply({message:"Wacht één minuut tussen aanvragen voor dezelfde container."});
 }
 const finish=async(outcome:string)=>{
  await admin.from("safecube_manual_requests").update({outcome}).eq("container_id",id).eq("attempted_at",claimTime);
  return {attempted_at:claimTime,outcome};
 };
 try{
  const norm=(x:unknown)=>typeof x==="string"?x.trim().toUpperCase():"";
  const clean=(x:unknown)=>typeof x==="string"&&x.trim()?x.trim().slice(0,200):null;
  const date=(x:unknown)=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}T/.test(x)&&Number.isFinite(Date.parse(x))?x.slice(0,10):null;
  async function lookup(number:string,type:"CT"|"BL"){
   const endpoint=new URL("https://api.sinay.ai/container-tracking/api/v2/shipment");
   endpoint.search=new URLSearchParams({shipmentNumber:number,shipmentType:type,route:"false",ais:"false"}).toString();
   if(sealine)endpoint.searchParams.set("sealine",sealine);
   const response=await fetch(endpoint,{headers:{API_KEY:apiKey!,accept:"application/json"},signal:AbortSignal.timeout(25000)});
   if(!response.ok){
    if(response.status===404)return {tracking:null,reason:"not_found",retry:true};
    return {tracking:null,reason:"HTTP "+response.status,retry:false};
   }
   const data=await response.json(),pod=data?.route?.pod;
   const containers=Array.isArray(data?.containers)?data.containers:[];
   const matched=containers.find((x:any)=>norm(x?.number)===n);
   if(type==="BL"?(!matched||norm(data?.metadata?.shipmentNumber)!==number):(norm(data?.metadata?.shipmentNumber)!==n&&!matched))return {tracking:null,reason:"no_match",retry:true};
   const arrived=matched?.status==="DELIVERED"||data?.metadata?.shippingStatus==="DELIVERED"||pod?.actual===true;
   const events=Array.isArray(matched?.events)?matched.events:[];
   const vesselEvents=events.filter((e:any)=>e?.isActual===true&&clean(e?.vessel?.name)&&date(e?.date)&&Date.parse(e.date)<=Date.now()).sort((a:any,b:any)=>Date.parse(b.date)-Date.parse(a.date));
   const multi=type==="BL"&&containers.length>1;
   const vessel=clean(vesselEvents[0]?.vessel?.name)||(!multi&&Array.isArray(data?.vessels)&&data.vessels.length===1?clean(data.vessels[0]?.name):null);
   const podCode=norm(pod?.location?.locode),podName=norm(pod?.location?.name);
   const arrivals=events.filter((e:any)=>e?.eventCode==="ARRI"&&e?.routeType==="SEA"&&date(e.date)&&(podCode?norm(e?.location?.locode)===podCode:podName&&norm(e?.location?.name)===podName));
   const actualArrival=arrived||arrivals.some((e:any)=>e.isActual===true);
   const estimates=[...new Set(arrivals.filter((e:any)=>e.isActual===false).map((e:any)=>date(e.date)))];
   const eta=actualArrival?null:multi?(estimates.length===1?estimates[0]:null):pod?.actual===false?date(pod.date):null;
   const tracking={vessel,carrier:clean(data?.metadata?.sealineName),carrier_code:clean(data?.metadata?.sealine),pol:clean(data?.route?.pol?.location?.name),pod:clean(pod?.location?.name),status:clean(matched?.status)||clean(data?.metadata?.shippingStatus),eta,provider_updated_at:clean(data?.metadata?.updatedAt),retrieved_at:new Date().toISOString(),lookup_type:type};
   const usable=Object.entries(tracking).some(([k,v])=>!["retrieved_at","provider_updated_at","lookup_type"].includes(k)&&v);
   return {tracking:usable?tracking:null,reason:actualArrival?"already_arrived":usable?"partial":"no_data",retry:!actualArrival};
  }
  const first=await lookup(n,"CT");
  let tracking=first.tracking,reason=first.reason,blAttempted=false;
  const bl=norm(c.bl_number);
  const validBl=/^[A-Z0-9][A-Z0-9 .\\/_-]{2,99}$/.test(bl);
  if(!tracking?.eta&&first.retry&&validBl){
   blAttempted=true;
   try{
    const second=await lookup(bl,"BL");
    if(second.tracking?.eta||(!tracking&&second.tracking))tracking=second.tracking;
    reason=second.reason;
   }catch{reason="BL-aanvraag mislukt";}
  }
  const suffix=blAttempted?" Ook gezocht op BL-nummer.":!tracking?.eta&&first.retry&&!validBl?" Vul een geldig BL-nummer in voor een tweede zoekpoging.":"";
  if(!tracking){const last_check=await finish(reason.startsWith("HTTP")||reason==="BL-aanvraag mislukt"?"request_failed":"no_data");return reply({last_check,message:(reason==="already_arrived"?"Safecube meldt dat de zending al is aangekomen.":reason.startsWith("HTTP")?"Safecube gaf geen bruikbaar resultaat ("+reason+").":"Safecube heeft geen overeenkomende trackinggegevens.")+suffix});}
  const {eta,vessel}=tracking;
  const previous=c.tracking_snapshot;
  const previousEta=previous?.eta&&previous?.retrieved_at
    ?{eta:previous.eta,retrieved_at:previous.retrieved_at,lookup_type:previous.lookup_type}
    :previous?.last_eta_result;
  const snapshot=!eta&&previousEta?{...tracking,last_eta_result:previousEta}:tracking;
  const patch:Record<string,unknown>={tracking_snapshot:snapshot};
  // Respect manual values. A later update never overwrites a concurrent manual edit.
  if(eta&&(!c.eta||c.eta===c.tracking_snapshot?.eta))patch.eta=eta;
  if(!c.vessel&&vessel)patch.vessel=vessel;
  let q=db.from("containers").update(patch).eq("id",id).eq("container_number",c.container_number).eq("archived",false);
  if(tracking.lookup_type==="BL")q=c.bl_number===null?q.is("bl_number",null):q.eq("bl_number",c.bl_number);
  if(patch.eta)q=c.eta?q.eq("eta",c.eta):q.is("eta",null);
  if(patch.vessel)q=c.vessel===null?q.is("vessel",null):q.eq("vessel",c.vessel);
  const updated=await q.select("eta,tracking_snapshot").maybeSingle();
  if(updated.error||!updated.data){const last_check=await finish("not_saved");return reply({last_check,message:"Tracking niet opgeslagen; container mogelijk inmiddels aangepast."});}
  const last_check=await finish(eta?"saved":"partial_saved");return reply({last_check,eta,stored_eta:updated.data.eta,tracking:updated.data.tracking_snapshot,source:"Safecube",message:eta?"ETA opgehaald via "+(tracking.lookup_type==="BL"?"BL-nummer":"containernummer")+".":"Trackinggegevens opgeslagen; nog geen geschatte aankomstdatum."+suffix});
 }catch{const last_check=await finish("request_failed");return reply({last_check,message:"Safecube-aanvraag mislukt; bestaande gegevens blijven intact."});}
});