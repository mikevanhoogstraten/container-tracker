import {createClient} from "npm:@supabase/supabase-js@2.49.0";
import {createAisHandler} from "./handler.ts";

Deno.serve(createAisHandler(createClient,(key)=>Deno.env.get(key)));
