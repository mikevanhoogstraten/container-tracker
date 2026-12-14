import {handleEta} from "./handler.ts";

// The Vault token is checked by handleEta. Keep shipment data out of pg_net logs.
Deno.serve(async(req)=>{
 if(req.method!=="POST")return new Response(null,{status:405});
 const response=await handleEta(req,true);
 if(!response.ok)return Response.json({ok:false},{status:response.status});
 const result=await response.json();
 return Response.json(result.ready===true?{ready:true,primary_ready:result.primary_ready===true,reserve_ready:result.reserve_ready===true}:{outcome:result.last_check?.outcome??"skipped",source:result.source==="Tracking One"||result.source==="Safecube"||result.source==="Tracking One · ONE-vaarschema"?result.source:null});
});
