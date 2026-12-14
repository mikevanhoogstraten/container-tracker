import {BATCH_SIZE,collect} from "./positions.ts";
import {fetchVesselRoute} from "./vessel-route.ts";
import {collectTrackingOne} from "./tracking-one-ais.ts";
import {resolveSharedPositions} from "./shared-cache.ts";

import {pacedSafecubeFetch,safecubeSlot} from "../_shared/safecube-rate.ts";

const cors = {
  "Access-Control-Allow-Origin":"https://mikevanhoogstraten.github.io",
  "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods":"POST, OPTIONS",
  "Cache-Control":"no-store", Vary:"Origin",
};
const reply = (data: unknown,status=200) => Response.json(data,{headers:cors,status});
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type ClientFactory = typeof import("npm:@supabase/supabase-js@2.49.0").createClient;
export function createAisHandler(createClient:ClientFactory, env:(key:string)=>string|undefined, providerFetch:typeof fetch=fetch){
 return async (req:Request)=>{

  if(req.method==="OPTIONS") return new Response(null,{status:204,headers:cors});
  if(req.method!=="POST") return reply({message:"POST required"},405);
  const token=req.headers.get("Authorization")?.replace(/^Bearer\s+/i,"");
  if(!token) return reply({message:"Unauthorized"},401);
  const db=createClient(env("SUPABASE_URL")!,env("SUPABASE_ANON_KEY")!,{
    global:{headers:{Authorization:"Bearer "+token}},auth:{persistSession:false}
  });
  const {data:{user},error:authError}=await db.auth.getUser(token);
  if(authError||!user) return reply({message:"Unauthorized"},401);
  const role=await db.rpc("get_tracker_role");
  if(role.error||!["inkoop","vertegenwoordiger"].includes(role.data)) return reply({message:"Forbidden"},403);

  let body; try{body=await req.json();}catch{return reply({message:"Invalid request"},400);}
  const action=body?.action??"refresh"; // Old mobile clients still refresh on open.
  if(action!=="refresh"&&action!=="cached_positions"&&action!=="vessel_route")return reply({message:"Invalid action"},400);
  const ids=body?.containerIds;
  if(!Array.isArray(ids)||ids.length===0||ids.length>BATCH_SIZE||(action==="vessel_route"&&ids.length!==1)||
     ids.some(id=>typeof id!=="string"||!uuid.test(id))) return reply({message:"Invalid containers"},400);
  // Only for approved representatives: resolve exact container IDs internally without
  // exposing BLs in the public read model. Purchasing keeps its existing RLS path.
  const serviceKey=env("SUPABASE_SERVICE_ROLE_KEY");
  if(!serviceKey) return reply({message:"Posities niet beschikbaar."},503);
  const admin=serviceKey?createClient(env("SUPABASE_URL")!,serviceKey,{auth:{persistSession:false}}):null;
  const positionDb=role.data==="vertegenwoordiger"?admin!:db;
  const result=await positionDb.from("containers").select("id,container_number,bl_number,tracking_snapshot,vessel,voyage_number,carrier_override,discharge_port_code")
    .in("id",[...new Set<string>(ids)]).eq("archived",false).is("actual_arrival",null)
    .eq("tracking_snapshot->>status","IN_TRANSIT");
  if(result.error) return reply({message:"Containers niet beschikbaar."},503);
  if(action==="vessel_route"){
    const c=result.data?.[0];
    if(!c||c.id!==ids[0])return reply({state:"no_match",route:null});
    const ship=c.tracking_snapshot?.vessel||c.vessel;
    return reply(await fetchVesselRoute(ship,env("TRACKING_ONE_API_KEY")?.trim()||"",providerFetch,req.signal));
  }
  if(!result.data.length) return reply({items:[]});
  const started=Date.now();
  const resolve=(positions:Parameters<typeof resolveSharedPositions>[1])=>resolveSharedPositions(result.data,positions,async(rows,checkedAt)=>{
    const stored=await admin!.rpc("sync_latest_safecube_ais",{p_rows:rows,p_checked_at:checkedAt});
    if(stored.error||!Array.isArray(stored.data))return [];
    return stored.data;
  },started);
  // Only uses existing cached rows (the cache resolver emits action "read"); no key,
  // Safecube requests or budget slots are consulted on opening a desktop map.
  if(action==="cached_positions"){
    const rows=result.data.map(c=>({id:c.id,state:"cache_miss"}));
    return reply({items:await resolve(rows)});
  }
  const primaryKey=env("TRACKING_ONE_API_KEY")?.trim();
  const apiKey=env("SAFECUBE_API_KEY")?.trim();
  if(!primaryKey&&!apiKey)return reply({message:"Geen AIS-bron geconfigureerd."},503);
  const primary=await collectTrackingOne(result.data,primaryKey||"",providerFetch,req.signal,started);
  const remaining=result.data.filter(c=>!primary.has(c.id));
  const paced=pacedSafecubeFetch(safecubeSlot(p=>admin!.rpc("safecube_request_slot",{p_cooldown:p})),
    {request:providerFetch,signal:req.signal,budgetMs:primaryKey?28000:42000});
  const reserve=remaining.length&&apiKey&&!req.signal.aborted
    ?await collect(remaining,apiKey,paced):remaining.map(c=>({id:c.id,state:"no_ais"}));
  const positions=[...Array.from(primary,([id,p])=>({id,...p})),...reserve.map(r=>({...r,...(r.state==="position"?{provider:"Safecube" as const}:{})}))];
  const items=await resolve(positions);
  return reply({items});
 };
}
