import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {createClient} from "npm:@supabase/supabase-js@2.49.0";
const origin="https://mikevanhoogstraten.github.io";
const cors={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin","Cache-Control":"no-store"};
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:cors});
const cutoff="2026-12-02T00:00:00Z";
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
 let id:string;let retry=false;try{const body=await req.json();id=body.containerId;retry=body.retry===true;}catch{return reply({message:"Invalid request"},400);}
 if(typeof id!=="string"||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return reply({message:"Invalid container"},400);
 const {data:c,error}=await db.from("containers").select("id,container_number,eta,archived,created_at").eq("id",id).single();
 if(error||!c)return reply({message:"Container not found"},404);
 if(c.eta||c.archived||(!retry&&(Date.parse(c.created_at)<Date.parse(cutoff)||Date.now()-Date.parse(c.created_at)>15*60*1000)))return reply({message:"Alleen nieuwe actieve containers zonder ETA kunnen aan de proef deelnemen."});
 const n=String(c.container_number).trim().toUpperCase();
 if(!/^[A-Z]{4}[0-9]{7}$/.test(n))return reply({message:"Containernummer niet geschikt voor automatische tracking."});
 const apiKey=Deno.env.get("SAFECUBE_API_KEY")?.trim();
 const serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!apiKey||!serviceKey)return reply({message:"Safecube nog niet geconfigureerd."},503);
 const admin=createClient(url,serviceKey,{auth:{persistSession:false}});
 // A unique container id plus two unique slots prevent duplicate or excess lookups, including concurrent submissions.
 let slot=0;
 if(retry){
  const claim=await admin.from("safecube_eta_pilot").update({outcome:"retry_pending",attempted_at:new Date().toISOString()}).eq("container_id",id).eq("outcome","provider_http_401").select("slot").maybeSingle();
  if(claim.error)return reply({message:"Herhaalaanvraag kon niet worden geregistreerd."},503);
  slot=claim.data?.slot||0;
 }else for(const candidate of [1,2]){
  const reservation=await admin.from("safecube_eta_pilot").insert({slot:candidate,container_id:id});
  if(!reservation.error){slot=candidate;break;}
  if(reservation.error.code!=="23505")return reply({message:"Proefregistratie mislukt."},503);
 }
 if(!slot)return reply({message:"De proeflimiet is bereikt of deze container is al opgevraagd."});
 const finish=async(outcome:string)=>{await admin.from("safecube_eta_pilot").update({outcome:retry?"retry_"+outcome:outcome}).eq("slot",slot).eq("container_id",id);};
 try{
  const endpoint=new URL("https://api.sinay.ai/container-tracking/api/v2/shipment");
  endpoint.search=new URLSearchParams({shipmentNumber:n,shipmentType:"CT",route:"false",ais:"false"}).toString();
  const response=await fetch(endpoint,{headers:{API_KEY:apiKey,accept:"application/json"},signal:AbortSignal.timeout(25000)});
  if(!response.ok){await finish("provider_http_"+response.status);return reply({message:"Safecube gaf geen bruikbaar resultaat (HTTP "+response.status+")."});}
  const data=await response.json();const pod=data?.route?.pod;
  if(String(data?.metadata?.shipmentNumber||"").toUpperCase()!==n||pod?.actual!==false||typeof pod.date!=="string"||!/^\d{4}-\d{2}-\d{2}T/.test(pod.date)||!Number.isFinite(Date.parse(pod.date))){
   await finish("no_eta");return reply({message:"Safecube heeft geen bevestigde geschatte aankomstdatum."});
  }
  const eta=pod.date.slice(0,10);
  const updated=await db.from("containers").update({eta}).eq("id",id).is("eta",null).eq("archived",false).select("eta").maybeSingle();
  if(updated.error||!updated.data){await finish("not_saved");return reply({message:"ETA niet opgeslagen; container mogelijk inmiddels aangepast."});}
  await finish("saved");return reply({eta:updated.data.eta,source:"Safecube"});
 }catch{await finish("request_failed");return reply({message:"Safecube-aanvraag mislukt; bestaande gegevens blijven intact."});}
});