// Candidate only; do not deploy until the separate authorization and recipe pass.
import {createClient} from 'npm:@supabase/supabase-js@2.112.2';
import {createFollowEdgeBoot} from './runtime/server/edgeBoot.mjs';
const brand='Lienora France';
let handle: (request: Request)=>Promise<Response>;
try {
 handle=createFollowEdgeBoot({brand,env:(name:string)=>Deno.env.get(name),createClient,fetchImpl:globalThis.fetch,connectTls:({hostname,port}:{hostname:string,port:number})=>Deno.connectTls({hostname,port})});
} catch {
 handle=async()=>new Response(JSON.stringify({status:'unavailable'}),{status:503,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
}
Deno.serve(handle);
