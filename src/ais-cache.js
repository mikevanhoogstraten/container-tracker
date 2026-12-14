const maxAge=72*60*60*1000;
const clockTolerance=5*60*1000;
const recoverable=new Set(['no_ais','request_failed','credits_unknown','not_tracked','cache_miss']);
const clean=x=>typeof x==='string'?x.trim().toUpperCase():'';
const vessel=c=>clean(c.tracking_snapshot?.vessel)||clean(c.vessel);

export const aisCacheKey=account=>account?'tracker:last-ais:v1:'+account:null;

export function candidateSignature(c){
 return JSON.stringify([c.container_number,vessel(c),c.voyage_number||'',c.tracking_snapshot?.carrier_code||'',c.tracking_snapshot?.lookup_type||'CT']);
}

export function isAisPosition(r){
 return r?.state==='position'&&Number.isFinite(r.lat)&&Math.abs(r.lat)<=90&&
  Number.isFinite(r.lng)&&Math.abs(r.lng)<=180&&(r.lat!==0||r.lng!==0)&&Number.isFinite(Date.parse(r.observedAt));
}

function recent(r,now){
 const age=now-Date.parse(r?.observedAt);
 return isAisPosition(r)&&age<=maxAge&&age>=-clockTolerance;
}

export function readAisCache(storage,key){
 try{
  const data=key&&JSON.parse(storage?.getItem(key)||'null');
  return data&&typeof data==='object'&&!Array.isArray(data)?data:{};
 }catch{return {}}
}

export function writeAisCache(storage,key,data){
 try{
  if(key&&Object.keys(data).length)storage?.setItem(key,JSON.stringify(data));
  else if(key)storage?.removeItem(key);
 }catch{/* Storage is optional. */}
}

export function mergeAisResults(candidates,records,previous,now=Date.now()){
 const positions={}, cache={};
 for(const c of candidates){
  const row=records[c.id], signature=candidateSignature(c), old=previous[c.id];
  const vesselName=vessel(c);
  const saved=vesselName&&old?.signature===signature&&recent(old.position,now)?old.position:null;
  if(isAisPosition(row)){
   const {lat,lng,observedAt,vessel,imo,mmsi,provider,course}=row;
   const position={state:'position',lat,lng,observedAt,vessel,imo,mmsi,...(['Tracking One','Safecube'].includes(provider)?{provider}:{}),...(typeof course==='number'&&course>=0&&course<360?{course}:{})};
   if(saved&&Date.parse(saved.observedAt)>Date.parse(observedAt)){
    cache[c.id]={signature,position:saved};
    positions[c.id]={...saved,cached:true};
   }else{
    if(recent(position,now)&&vesselName) cache[c.id]={signature,position};
    positions[c.id]=row.cached===true?{...position,cached:true}:position;
   }
  }else if(saved&&recoverable.has(row?.state)){
   cache[c.id]={signature,position:saved};
   positions[c.id]={...saved,cached:true};
  }else if(row)positions[c.id]=row;
 }
 return {positions,cache};
}

// Device policy does not change just because a desktop window gets narrower.
export function autoRefreshAis(nav){
 if(!nav)return false;
 return nav.userAgentData?.mobile===true||/Android|iPhone|iPad|iPod/i.test(nav.userAgent||'')||
  (/Mac/i.test(nav.platform||'')&&nav.maxTouchPoints>1);
}
