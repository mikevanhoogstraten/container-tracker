import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {createClient} from "npm:@supabase/supabase-js@2.49.0";
import {lookupLabel} from "./shipment-lookup.ts";
import {lookupProviders} from "./tracking-one.ts";
import {lookupVoyageSchedule} from "./voyage-schedule.ts";
import {pacedSafecubeFetch,safecubeSlot} from "../_shared/safecube-rate.ts";
const origin="https://mikevanhoogstraten.github.io";
const cors={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin","Cache-Control":"no-store"};
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:cors});

export async function handleEta(req:Request,scheduled=false){
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST")return reply({message:"POST required"},405);
 const url=Deno.env.get("SUPABASE_URL")!,key=Deno.env.get("SUPABASE_ANON_KEY")!;
 let db;
 if(scheduled){
  const token=req.headers.get("x-eta-cron-token")||"";
  if(!/^[a-f0-9]{64}$/.test(token))return reply({message:"Unauthorized"},401);
  const serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!serviceKey)return reply({message:"Integration not configured"},503);
  db=createClient(url,serviceKey,{auth:{persistSession:false}});
  const allowed=await db.rpc("authorize_eta_schedule",{p_token:token});
  if(allowed.error||allowed.data!==true)return reply({message:"Unauthorized"},401);
 }else{
  const token=req.headers.get("Authorization")?.replace(/^Bearer\s+/i,"")||"";
  if(!token)return reply({message:"Unauthorized"},401);
  db=createClient(url,key,{global:{headers:{Authorization:"Bearer "+token}},auth:{persistSession:false}});
  const {data:{user},error:authError}=await db.auth.getUser(token);
  if(authError||!user)return reply({message:"Unauthorized"},401);
  const approved=await db.rpc("is_app_user");
  if(approved.error||approved.data!==true)return reply({message:"Forbidden"},403);
 }
 let body:any;try{body=await req.json();}catch{return reply({message:"Invalid request"},400);}
 const paced=(admin:any,budgetMs=55000)=>pacedSafecubeFetch(safecubeSlot(p=>admin.rpc("safecube_request_slot",{p_cooldown:p})),{signal:req.signal,budgetMs,shipmentTimeoutMs:25000});
 if(scheduled){
  if(body?.action==="probe"){
   const primary_ready=Deno.env.get("TRACKING_ONE_API_KEY")?.trim().startsWith("trk_")===true;
   const reserve_ready=!!Deno.env.get("SAFECUBE_API_KEY")?.trim();
   return reply({ready:primary_ready||reserve_ready,primary_ready,reserve_ready},primary_ready||reserve_ready?200:503);
  }
  if(body?.action!=="scheduled_eta")return reply({message:"Invalid scheduled action"},400);
 }
 if(body?.action==="sealines"){
  const apiKey=Deno.env.get("SAFECUBE_API_KEY")?.trim();
  const serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!apiKey||!serviceKey)return reply({message:"Safecube nog niet geconfigureerd."},503);
  try{
   const admin=createClient(url,serviceKey,{auth:{persistSession:false}});
   const r=await paced(admin)("https://api.sinay.ai/container-tracking/api/v2/sealines",{headers:{API_KEY:apiKey,accept:"application/json"}});
   if(!r.ok)return reply({message:"Rederijlijst niet beschikbaar."},503);
   const payload=await r.json();
   if(!Array.isArray(payload?.sealines))return reply({message:"Rederijlijst niet beschikbaar."},503);
   const sealines=payload.sealines.filter((x:any)=>x?.active===true&&x?.activeTypes?.ct===true&&x?.maintenance!==true&&typeof x.name==="string"&&Array.isArray(x.scacCodes)).map((x:any)=>({name:x.name.slice(0,200),codes:x.scacCodes.filter((v:any)=>typeof v==="string"&&/^[A-Z0-9]{4}$/.test(v)),prefixes:Array.isArray(x.prefixes)?x.prefixes.filter((v:any)=>typeof v==="string"&&/^[A-Z]{3,4}$/.test(v)):[]}));
   return reply({sealines});
  }catch{return reply({message:"Rederijlijst niet beschikbaar."},503);}
 }
 const id=body?.containerId,readLastCheck=body?.action==="last_check";
 if(!scheduled&&body?.manual!==true&&!readLastCheck)return reply({message:"Gebruik de handmatige trackingknop."},400);
 if(typeof id!=="string"||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return reply({message:"Invalid container"},400);
 const {data:c,error}=await db.from("containers").select("id,container_number,eta,vessel,archived,created_at,tracking_snapshot,carrier_override,bl_number,voyage_number,discharge_port_code,schedule_eta,actual_arrival").eq("id",id).single();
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
 if(c.archived||(scheduled&&(c.actual_arrival||c.tracking_snapshot?.status==="DELIVERED")))return reply({message:"Deze container is gearchiveerd."});
 const codes:Record<string,string>={MSC:"MSCU",MAERSK:"MAEU",CMACGM:"CMDU",HAPAG:"HLCU",OOCL:"OOLU",COSCO:"COSU",EVERGREEN:"EGLV",ONE:"ONEY",YANGMING:"YMLU",HMM:"HDMU",ZIM:"ZIMU",PIL:"PCIU",WANHAI:"WHLC"};
 const sealine=Object.hasOwn(codes,c.carrier_override)?codes[c.carrier_override]:typeof c.carrier_override==="string"&&/^SCAC:[A-Z0-9]{4}$/.test(c.carrier_override)?c.carrier_override.slice(5):null;

 const n=String(c.container_number).trim().toUpperCase();
 if(!/^[A-Z]{4}[0-9]{7}$/.test(n))return reply({message:"Containernummer niet geschikt voor automatische tracking."});
 const backupKey=Deno.env.get("SAFECUBE_API_KEY")?.trim();
 const primaryKey=Deno.env.get("TRACKING_ONE_API_KEY")?.trim();
 const serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if((!primaryKey&&!backupKey)||!serviceKey)return reply({message:"ETA-bronnen nog niet geconfigureerd."},503);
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
  const {tracking,reason,attempted,usableReference,mayLookUpReference,source}=await lookupProviders({container:n,reference:c.bl_number,port:c.discharge_port_code,primaryKey,backupKey,sealine,signal:req.signal},{backup:()=>paced(admin,primaryKey?39000:55000)});
  const suffix=attempted.includes("BK")?" Ook gezocht op B/L- en boekingsnummer."
   :attempted.includes("BL")?" Ook gezocht op B/L-nummer."
   :mayLookUpReference&&!usableReference?" Vul het B/L- of boekingsnummer van de rederij in om ook daarop te zoeken.":"";
  const failed=reason.startsWith("HTTP")||reason==="request_failed"||reason==="timeout";
  const statusText=reason==="already_arrived"?source+" meldt dat de zending al is aangekomen."
   :reason.startsWith("HTTP")?source+" gaf geen bruikbaar resultaat ("+reason+")."
   :reason==="timeout"?source+" reageerde niet op tijd. De bestaande ETA blijft staan."
   :reason==="request_failed"?"De ETA-aanvraag kon niet worden afgerond. De bestaande ETA blijft staan."
   :source+" vond geen ETA voor deze container.";
  const eta=tracking?.eta;
  const vessel=tracking?.vessel;
  const previous=c.tracking_snapshot;
  const previousEta=previous?.eta&&previous?.retrieved_at
    ?{eta:previous.eta,retrieved_at:previous.retrieved_at,lookup_type:previous.eta_lookup_type||previous.lookup_type,source:previous.source||"Safecube"}
    :previous?.last_eta_result;
  const patch:Record<string,unknown>={};
  if(tracking){
   // The map still asks Safecube. Preserve its known exact B/L or booking lookup and vessel hint.
   const snapshot=source==="Tracking One"?{
    ...tracking,vessel:previous?.vessel||c.vessel||null,eta_lookup_type:tracking.lookup_type,
    lookup_type:previous?.lookup_type||"CT",lookup_reference:previous?.lookup_reference,
   }:tracking;
   patch.tracking_snapshot=!eta&&previousEta?{...snapshot,last_eta_result:previousEta}:snapshot;
  }
  // A validated carrier ETA takes precedence over a manually entered ETA.
  if(eta)patch.eta=eta;
  if(source==="Safecube"&&!c.vessel&&vessel)patch.vessel=vessel;
  if((eta||reason==="already_arrived")&&c.schedule_eta?.source==="Tracking One · vaarschema")patch.schedule_eta=null;

  let scheduleNotice="",foundSchedule=false;
  // Not a substitute for provider downtime or a confirmed actual arrival.
  if(!eta&&!failed&&reason!=="already_arrived"&&!c.actual_arrival){
   // This release only enables Safecube. A later, separately approved release may supply a schedule-provider key.
   const key=null;
   const result=await lookupVoyageSchedule({
    vessel:c.vessel||tracking?.vessel||previous?.vessel,
    voyage:c.voyage_number,
    portCode:c.discharge_port_code||tracking?.pod_code||previous?.pod_code,
    carrier:sealine||tracking?.carrier_code||previous?.carrier_code,
   },key);
   if(result.state==="matched"){
    patch.schedule_eta=result.schedule;
    foundSchedule=true;
    scheduleNotice=result.schedule.match_type==="direction_change"
     ?" Het vaarschema toont voor dit schip aan dezelfde loshaven een ander voyage ("+result.schedule.voyage+" in plaats van "+result.schedule.input_voyage+"). Dit is een scheepsindicatie; controleer welk voyage voor je container geldt."
     :" Indicatieve scheeps-ETA gevonden voor dit voyage en deze loshaven; dit bevestigt niet dat de container aan boord is.";
   }else if(result.state==="not_configured"){
    scheduleNotice=" Er is nog geen automatische vaarschemabron aangesloten.";
   }else if(result.state==="needs_details"){
    scheduleNotice=" Vul schip, voyagenummer en loshavencode in bij Transportgegevens en kies de rederij.";
   }else if(result.state==="no_match"){
    scheduleNotice=" Geen eenduidige scheeps-ETA gevonden voor dit schip, voyage en deze loshaven.";
   }else scheduleNotice=" Het vaarschema is tijdelijk niet beschikbaar.";
  }
  if(!Object.keys(patch).length){
   const last_check=await finish(failed?"request_failed":"no_data");
   return reply({last_check,message:statusText+suffix+scheduleNotice});
  }
  let q=db.from("containers").update(patch).eq("id",id).eq("container_number",c.container_number).eq("archived",false);
  if(scheduled)q=q.is("actual_arrival",null);
  if(tracking?.lookup_type!=="CT"||foundSchedule)q=c.bl_number===null?q.is("bl_number",null):q.eq("bl_number",c.bl_number);
  q=c.carrier_override==null?q.is("carrier_override",null):q.eq("carrier_override",c.carrier_override);
  if(foundSchedule)q=c.eta?q.eq("eta",c.eta):q.is("eta",null);
  if(patch.vessel||foundSchedule)q=c.vessel===null?q.is("vessel",null):q.eq("vessel",c.vessel);
  if(tracking)q=c.discharge_port_code==null?q.is("discharge_port_code",null):q.eq("discharge_port_code",c.discharge_port_code);
  if(foundSchedule){
   q=c.voyage_number==null?q.is("voyage_number",null):q.eq("voyage_number",c.voyage_number);
   q=c.discharge_port_code==null?q.is("discharge_port_code",null):q.eq("discharge_port_code",c.discharge_port_code);
   q=q.is("actual_arrival",null);
  }
  const updated=await q.select("eta,tracking_snapshot,schedule_eta").maybeSingle();
  if(updated.error||!updated.data){const last_check=await finish("not_saved");return reply({last_check,message:"Tracking niet opgeslagen; container mogelijk inmiddels aangepast."});}
  const last_check=await finish(eta?"saved":foundSchedule?"schedule_saved":failed?"request_failed":"partial_saved");
  return reply({last_check,eta,stored_eta:updated.data.eta,tracking:updated.data.tracking_snapshot,source,
    message:eta?"ETA opgehaald via "+source+" ("+lookupLabel(tracking!.lookup_type)+").":statusText+suffix+scheduleNotice});
 }catch{const last_check=await finish("request_failed");return reply({last_check,message:"ETA-aanvraag mislukt; bestaande gegevens blijven intact."});}
}
