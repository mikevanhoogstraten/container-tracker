import {handleEta} from "./handler.ts";
Deno.serve((req)=>handleEta(req));
