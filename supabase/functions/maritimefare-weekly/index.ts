const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json"}});
const url=Deno.env.get("SUPABASE_URL")!;
const role=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const dbHeaders={"apikey":role,"Authorization":"Bearer "+role,"Content-Type":"application/json"};
const table=url+"/rest/v1/maritimefare_weekly_rates";
function weekStart(){
 const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Amsterdam",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
 const get=(s:string)=>Number(parts.find(p=>p.type===s)?.value);
 const d=new Date(Date.UTC(get("year"),get("month")-1,get("day")));
 d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);
 return d.toISOString().slice(0,10);
}
Deno.serve(async(req)=>{
 if(req.method!=="POST")return reply({error:"method_not_allowed"},405);
 const token=req.headers.get("x-maritimefare-cron-token")||"";
 if(!/^[a-f0-9]{64}$/.test(token))return reply({error:"unauthorized"},401);
 const auth=await fetch(url+"/rest/v1/rpc/authorize_maritimefare_schedule",{method:"POST",headers:dbHeaders,body:JSON.stringify({p_token:token})});
 if(!auth.ok || await auth.json()!==true)return reply({error:"unauthorized"},401);
 const key=Deno.env.get("MARITIMEFARE_API_KEY");
 if(!key)return reply({error:"missing_api_key"},503);
 let body;try{body=await req.json()}catch{return reply({error:"bad_request"},400)}
 const origin=body.origin;
 const providerOrigin=origin==="CNNGB"?"CNNBO":origin==="CNXMN"?"CNXIA":origin; const providerDestination="NLROT";
 if(!["CNNGB","CNSHA","CNTJN","CNXMN"].includes(origin))return reply({error:"unsupported_route"},400);
 if(body.action==="validate")return reply({status:"ready",origin,providerOrigin,providerDestination});
 const week=weekStart();
 const identity={origin,destination:"NLRTM",week_start:week};
 const filter="?origin=eq."+origin+"&destination=eq.NLRTM&week_start=eq."+week;
 const claim=await fetch(table+"?on_conflict=origin,destination,week_start",{method:"POST",headers:{...dbHeaders,Prefer:"resolution=ignore-duplicates,return=representation"},body:JSON.stringify(identity)});
 if(!claim.ok)return reply({error:"claim_failed"},500);
 if(!(await claim.json()).length)return reply({status:"already_attempted",...identity});
 async function finish(values:Record<string,unknown>){
  const res=await fetch(table+filter,{method:"PATCH",headers:{...dbHeaders,Prefer:"return=minimal"},body:JSON.stringify({...values,completed_at:new Date().toISOString()})});
  if(!res.ok)throw new Error("storage_failed");
 }
 let status:number|null=null;
 try{
  const res=await fetch("https://maritimefare.com/api/v1/rates?origin="+providerOrigin+"&destination="+providerDestination,{headers:{Authorization:"Bearer "+key},redirect:"error",signal:AbortSignal.timeout(25000)});
  status=res.status;
  const data=await res.json();
  if(!res.ok){const code=typeof data?.error?.code==="string"?data.error.code:"http_error";await finish({status:"error",http_status:status,error_code:code});return reply({status:"error",http_status:status,error_code:code},502)}
  const sizes=["20GP","40GP","40HQ"].filter(s=>Number.isFinite(data?.containers?.[s]?.typical)&&data.containers[s].typical>0);
  if(data?.origin?.code!==providerOrigin||data?.destination?.code!==providerDestination||data.currency!=="USD"||!sizes.length){await finish({status:"error",http_status:status,error_code:"invalid_response",payload:data});return reply({error:"invalid_response"},502)}
  await finish({status:"success",http_status:status,payload:data});
  return reply({status:"success",...identity,updated_at:data.updated_at,prices:Object.fromEntries(sizes.map(s=>[s,{typical:data.containers[s].typical,lowest:data.containers[s].lowest,highest:data.containers[s].highest,carriers:data.containers[s].carriers}]))});
 }catch{try{await finish({status:"error",http_status:status,error_code:"request_or_storage_error"})}catch{}return reply({error:"request_or_storage_error"},502)}
});