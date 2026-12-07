import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

const live=process.env.ETA_DEPLOY_FIXTURES?JSON.parse(await readFile(process.env.ETA_DEPLOY_FIXTURES,'utf8')):null;
const handler=await readFile(new URL('../supabase/functions/safecube-eta/handler.ts',import.meta.url),'utf8');
const cases=live?live.filter(f=>f.name!=='safecube-ais').map(f=>[f.name,f.files.find(x=>x.name===(f.name==='scheduled-eta'?'handler.ts':'index.ts')).content,f.name==='scheduled-eta']):[['interactive',handler,false],['scheduled',handler,true]];
const id='20000000-0000-4000-8000-000000000001';
const date='2026-12-09';
for(const [name,source,scheduled] of cases){
 test(name+' applies validated Safecube ETA without discarding existing on misses',async()=>{
  const temp=await mkdtemp(join(tmpdir(),'eta-test-'));
  const api=join(temp,'handler.ts');
  let respond;
  const code=source.replace(/^import .*;$/gm,'').replace(/\bDeno\.serve\(async\(req:Request\)=>\{/,'export async function handleEta(req:Request){').replace(/\n\}\);\s*$/,'\n}');
  await writeFile(api,'const {Deno,createClient,lookupEta,lookupVoyageSchedule,lookupLabel,pacedSafecubeFetch,safecubeSlot}=globalThis.__fakeEta;\n'+code);
  let container,claimed,patch,filters,result,onLookup,request;
  function query(table){
   let action,values;
   const clauses=[];
   const q={select(){return q},eq(k,v){clauses.push([k,v]);return q},is(k,v){clauses.push([k,v]);return q},
    update(v){action='update';values=v;return q},insert(v){action='insert';values=v;return q},
    single(){return Promise.resolve({data:{...container}})},
    maybeSingle(){patch=values;filters=clauses;if(!clauses.every(([k,v])=>container[k]===v))return Promise.resolve({data:null});Object.assign(container,values);return Promise.resolve({data:container});},
    then(resolve,reject){if(table==='safecube_manual_requests'&&action==='insert')claimed=values;
     if(table==='safecube_manual_requests'&&action==='update')claimed={...claimed,...values};
     return Promise.resolve({error:null}).then(resolve,reject);}};
   return q;
  }
  globalThis.__fakeEta={
   Deno:{env:{get:()=> 'synthetic'}},
   createClient:()=>({from:query,rpc:async()=>({data:true}),auth:{getUser:async()=>({data:{user:{id}}})}}),
   lookupEta:async()=>{onLookup?.();return result;},
   lookupVoyageSchedule:async()=>({state:'not_configured'}),
   pacedSafecubeFetch:()=>fetch,safecubeSlot:()=>async()=>0,lookupLabel:value=>value};
  try{
   respond=(await import(pathToFileURL(api).href)).handleEta;
   async function run({eta,method='CT',manualDuringLookup=false,changeCarrier=false,arrivedDuringLookup=false}={}){
    container={id,container_number:'TCKU6067569',eta:'2026-12-10',archived:false,actual_arrival:null,carrier_override:'ONE',bl_number:'TEST-BL',vessel:'TEST',tracking_snapshot:null};
    patch=null; filters=null;
    result={tracking:eta?{eta,lookup_type:method,retrieved_at:'2026-12-07T12:45:00Z'}:null,reason:eta?'matched':'not_found',attempted:[method],usableReference:true};
    onLookup=()=>{if(manualDuringLookup)container.eta='2026-12-11'; if(changeCarrier)container.carrier_override='HMM'; if(arrivedDuringLookup)container.actual_arrival='2026-12-07';};
    request=new Request('https://test.invalid',{method:'POST',headers:{Authorization:'Bearer synthetic','x-eta-cron-token':'a'.repeat(64)},body:JSON.stringify({manual:true,action:scheduled?'scheduled_eta':undefined,containerId:id})});
    return (await respond(request,scheduled)).json();
   }
   for(const method of ['CT','BL','BK']){
    const reply=await run({eta:date,method,manualDuringLookup:true});
    assert.equal(reply.stored_eta,date);assert.equal(patch.eta,date);assert.equal(container.eta,date);
    assert.equal(container.tracking_snapshot.eta,date);assert.equal(claimed.outcome,'saved');
    assert.equal(filters.some(([k])=>k==='eta'),false);
   }
   await run();
   assert.equal(container.eta,'2026-12-10');assert.equal(patch,null);assert.equal(claimed.outcome,'no_data');
   await run({eta:date,changeCarrier:true});
   assert.equal(container.eta,'2026-12-10');assert.equal(claimed.outcome,'not_saved');
   if(scheduled){
    await run({eta:date,arrivedDuringLookup:true});
    assert.equal(container.eta,'2026-12-10');assert.equal(claimed.outcome,'not_saved');
   }
  }finally{delete globalThis.__fakeEta;await rm(temp,{recursive:true,force:true});}
 });
}
