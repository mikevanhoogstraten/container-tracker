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
 const {data:c,error}=await db.from("containers").select("id,container_number,eta,vessel,archived,created_at,tracking_snapshot,carrier_override").eq("id",id).single();
 if(error||!c)return reply({message:"Container not found"},404);
 if(c.archived||(!retry&&(Date.parse(c.created_at)<Date.parse(cutoff)||Date.now()-Date.parse(c.created_at)>15*60*1000)))return reply({message:"Alleen nieuwe actieve containers kunnen aan de proef deelnemen."});
 const codes:Record<string,string>={MSC:"MSCU",MAERSK:"MAEU",CMACGM:"CMDU",HAPAG:"HLCU",OOCL:"OOLU",COSCO:"COSU",EVERGREEN:"EGLV",ONE:"ONEY",YANGMING:"YMLU",HMM:"HDMU",ZIM:"ZIMU",PIL:"PCIU",WANHAI:"WHLC"};
 const sealine=Object.hasOwn(codes,c.carrier_override)?codes[c.carrier_override]:null;
 if(retry&&c.tracking_snapshot&&!sealine)return reply({message:"Kies eerst de rederij die op je boeking of Safecube staat."});
 const n=String(c.container_number).trim().toUpperCase();
 if(!/^[A-Z]{4}[0-9]{7}$/.test(n))return reply({message:"Containernummer niet geschikt voor automatische tracking."});
 const apiKey=Deno.env.get("SAFECUBE_API_KEY")?.trim();
 const serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!apiKey||!serviceKey)return reply({message:"Safecube nog niet geconfigureerd."},503);
 const admin=createClient(url,serviceKey,{auth:{persistSession:false}});
 // A unique container id plus two unique slots prevent duplicate or excess lookups, including concurrent submissions.
 let slot=0;
 if(retry){
  const claim=await admin.from("safecube_eta_pilot").update({outcome:"retry_pending",attempted_at:new Date().toISOString()}).eq("container_id",id).in("outcome",sealine&&!c.eta?["provider_http_401","retry_no_eta","retry_request_failed","tracking_retry_partial_saved"]:["provider_http_401","retry_no_eta","retry_request_failed"]).select("slot").maybeSingle();
  if(claim.error)return reply({message:"Herhaalaanvraag kon niet worden geregistreerd."},503);
  slot=claim.data?.slot||0;
 }else for(const candidate of [1,2]){
  const reservation=await admin.from("safecube_eta_pilot").insert({slot:candidate,container_id:id});
  if(!reservation.error){slot=candidate;break;}
  if(reservation.error.code!=="23505")return reply({message:"Proefregistratie mislukt."},503);
 }
 if(!slot)return reply({message:"De proeflimiet is bereikt of deze container is al opgevraagd."});
 const finish=async(outcome:string)=>{await admin.from("safecube_eta_pilot").update({outcome:retry?(c.tracking_snapshot?"carrier_retry_":"tracking_retry_")+outcome:outcome}).eq("slot",slot).eq("container_id",id);};
 try{
  const endpoint=new URL("https://api.sinay.ai/container-tracking/api/v2/shipment");
  endpoint.search=new URLSearchParams({shipmentNumber:n,shipmentType:"CT",route:"false",ais:"false"}).toString();
  if(sealine)endpoint.searchParams.set("sealine",sealine);
  const response=await fetch(endpoint,{headers:{API_KEY:apiKey,accept:"application/json"},signal:AbortSignal.timeout(25000)});
  if(!response.ok){await finish("provider_http_"+response.status);return reply({message:"Safecube gaf geen bruikbaar resultaat (HTTP "+response.status+")."});}
  const data=await response.json();const pod=data?.route?.pod;
  const norm=(x:unknown)=>typeof x==="string"?x.trim().toUpperCase():"";
  const matched=Array.isArray(data?.containers)?data.containers.find((x:any)=>norm(x?.number)===n):null;
  if(norm(data?.metadata?.shipmentNumber)!==n && !matched){await finish("no_match");return reply({message:"Safecube heeft geen overeenkomende container teruggegeven."});}
  const clean=(x:unknown)=>typeof x==="string"&&x.trim()?x.trim().slice(0,200):null;
  const date=(x:unknown)=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}T/.test(x)&&Number.isFinite(Date.parse(x))?x.slice(0,10):null;
  const events=Array.isArray(matched?.events)?matched.events:[];
  const vesselEvents=events.filter((e:any)=>e?.isActual===true&&clean(e?.vessel?.name)&&date(e?.date)&&Date.parse(e.date)<=Date.now()).sort((a:any,b:any)=>Date.parse(b.date)-Date.parse(a.date));
  const vessel=clean(vesselEvents[0]?.vessel?.name)||(Array.isArray(data?.vessels)&&data.vessels.length===1?clean(data.vessels[0]?.name):null);
  const eta=pod?.actual===false?date(pod.date):null;
  const tracking={vessel,carrier:clean(data?.metadata?.sealineName),carrier_code:clean(data?.metadata?.sealine),pol:clean(data?.route?.pol?.location?.name),pod:clean(pod?.location?.name),status:clean(matched?.status)||clean(data?.metadata?.shippingStatus),eta,provider_updated_at:clean(data?.metadata?.updatedAt),retrieved_at:new Date().toISOString()};
  if(!Object.entries(tracking).some(([k,v])=>!["retrieved_at","provider_updated_at"].includes(k)&&v)){await finish("no_data");return reply({message:"Safecube heeft nog geen bruikbare trackinggegevens."});}
  const patch:Record<string,unknown>={tracking_snapshot:tracking};
  // Respect manual values. A later update never overwrites a concurrent manual edit.
  if(!c.eta&&eta)patch.eta=eta;
  if(!c.vessel&&vessel)patch.vessel=vessel;
  let q=db.from("containers").update(patch).eq("id",id).eq("container_number",c.container_number).eq("archived",false);
  if(patch.eta)q=q.is("eta",null);
  if(patch.vessel)q=q.eq("vessel","");
  const updated=await q.select("eta,tracking_snapshot").maybeSingle();
  if(updated.error||!updated.data){await finish("not_saved");return reply({message:"Tracking niet opgeslagen; container mogelijk inmiddels aangepast."});}
  await finish(eta?"saved":"partial_saved");return reply({eta:updated.data.eta,tracking:updated.data.tracking_snapshot,source:"Safecube",message:eta?"Trackinggegevens opgeslagen.":"Trackinggegevens opgeslagen; nog geen geschatte aankomstdatum."});
 }catch{await finish("request_failed");return reply({message:"Safecube-aanvraag mislukt; bestaande gegevens blijven intact."});}
});