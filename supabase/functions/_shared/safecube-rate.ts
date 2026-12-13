// One admission clock lives in Postgres, not in an Edge instance or browser.
type Slot = (cooldown: boolean) => Promise<number>;
type RpcReply = {data:unknown;error:unknown};
const sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve,ms));
export function safecubeSlot(call: (cooldown:boolean) => PromiseLike<RpcReply>): Slot {
 return async cooldown=> {
  const {data,error}=await call(cooldown);
  if(error||typeof data!=="number"||!Number.isInteger(data)||data<0||data>11000)
   throw new Error("Safecube request budget unavailable");
  return data;
 };
}

export function pacedSafecubeFetch(slot:Slot,opts:{
 request?:typeof fetch; signal?:AbortSignal; budgetMs?:number; shipmentTimeoutMs?:number; now?:()=>number; wait?:(ms:number)=>Promise<void>;
}={}): typeof fetch {
 const {request=fetch,signal:caller,budgetMs=42000,shipmentTimeoutMs=10000,now=()=>performance.now(),wait=sleep}=opts;
 const deadline=now()+budgetMs;
 async function pause(ms:number,signals:AbortSignal[]){
  const signal=signals.length?AbortSignal.any(signals):null;
  if(signal?.aborted)throw signal.reason;
  let abort: (()=>void)|undefined;
  try{
   if(signal)await Promise.race([wait(ms),new Promise<never>((_,reject)=>{
    abort=()=>reject(signal.reason);
    signal.addEventListener("abort",abort,{once:true});
   })]);
   else await wait(ms);
  }finally{if(abort)signal?.removeEventListener("abort",abort);}
 }
 return async (input,init)=>{
  const url=new URL(typeof input==="string"?input:input instanceof URL?input.href:input.url);
  // Only the existing SafeCube GETs are admitted/retried; reject mismatched hosts or methods.
  if(url.origin!=="https://api.sinay.ai"||!url.pathname.startsWith("/container-tracking/api/v2/")||
     (init?.method??(input instanceof Request?input.method:"GET")).toUpperCase()!=="GET")throw new Error("Not a Safecube tracking request");
  const signals=[caller,init?.signal,input instanceof Request?input.signal:undefined].filter((s):s is AbortSignal=>Boolean(s));
  const callerSignal=signals.length?AbortSignal.any(signals):undefined;
  const ensureTime=()=>{callerSignal?.throwIfAborted();if(now()>=deadline)throw new Error("Safecube wait budget expired");};
  async function send(){
   while(true){
    ensureTime();
    const ms=await slot(false);
    ensureTime();
    if(ms===0)break;
    if(now()+ms+35>=deadline)throw new Error("Safecube wait budget expired");
    await pause(ms+35,signals);
   }
   const upstreamMs=url.pathname.includes("/consumption/")?3000:url.pathname.endsWith("/shipment")?shipmentTimeoutMs:10000;
   const callTimeout=AbortSignal.timeout(Math.max(1,Math.min(upstreamMs,Math.floor(deadline-now()))));
   return request(input,{...init,redirect:"error",signal:AbortSignal.any([...signals,callTimeout])});
  }
  const first=await send();
  if(first.status!==429)return first;
  // Even the callers that cannot wait contribute the shared cooldown. One retry at most.
  await slot(true);
  if(now()+11000+35>=deadline||callerSignal?.aborted)return first;
  await first.body?.cancel().catch(()=>{});
  await pause(11035,signals);
  const retry=await send();
  if(retry.status===429)await slot(true);
  return retry;
 };
}
