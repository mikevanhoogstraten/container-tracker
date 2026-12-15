import {useEffect,useMemo,useRef,useState} from 'react';
import {aisLoadPlan} from './map-selection.js';
import {aisCacheKey,candidateSignature,autoRefreshAis as isMobileAis,isAisPosition as isPosition,mergeAisResults,readAisCache,writeAisCache} from './ais-cache.js';
const isEligible=c=>!c.archived&&!c.actual_arrival&&c.tracking_snapshot?.status==='IN_TRANSIT';
const shipKey=(r,c,mmsiToImo)=>r.imo?'imo:'+r.imo:r.mmsi?(mmsiToImo.get(r.mmsi)||'mmsi:'+r.mmsi):'container:'+c.id;
export function useTrackedShips({db,accountId,containers,loading,focusRequest}){
  const candidates=useMemo(()=>containers.filter(isEligible),[containers]);
  const identity=JSON.stringify(candidates.map(c=>[c.id,candidateSignature(c)]).sort((a,b)=>a[0].localeCompare(b[0])));
  const hasCandidates=candidates.length>0;
  const cache=useRef({});
  const [response,setResponse]=useState(null),[busy,setBusy]=useState(false),[revision,setRevision]=useState(0);
  const [fetchMode,setFetchMode]=useState('cached_positions');
  const consumedRevision=useRef(0),consumedFocus=useRef(null);
  const [autoRefresh]=useState(()=>isMobileAis(window.navigator));
  const results=response?.identity===identity?response.positions:null;
  const [checked,setChecked]=useState(0);
  useEffect(()=>{
    let cancelled=false;
    const controller=new AbortController();
    const requested=JSON.parse(identity).map(([id])=>id);
    const cacheKey=aisCacheKey(accountId);
    let storage;try{storage=window.localStorage;}catch{}
    const manual=revision!==consumedRevision.current;
    const focusNew=Boolean(focusRequest&&focusRequest.token!==consumedFocus.current&&!loading);
    if(!requested.length){setResponse(null);setBusy(false);return;}
    consumedRevision.current=revision;
    const plan=aisLoadPlan(requested,{selectedId:focusRequest?.id,focusNew,manual,autoRefresh});
    const mode=plan.some(p=>p.mode==='refresh')?'refresh':'cached_positions';
    setBusy(true);setFetchMode(mode);
    const cacheMiss=Object.fromEntries(requested.map(id=>[id,{state:'cache_miss'}]));
    if(plan[0].mode==='cached_positions'){
      const now=Date.now();
      const last=mergeAisResults(candidates,cacheMiss,{...cache.current,...readAisCache(storage,cacheKey)},now);
      setResponse({identity,positions:last.positions});setChecked(now);
    }
    function commit(records){
      if(cancelled)return;
      const now=Date.now();
      const merged=mergeAisResults(candidates,records,{...cache.current,...readAisCache(storage,cacheKey)},now);
      cache.current=merged.cache;writeAisCache(storage,cacheKey,merged.cache);
      setResponse({identity,positions:merged.positions});setChecked(now);
    }
    async function refresh(){
      const records={...cacheMiss};
      for(const step of plan){
       if(cancelled)break;
       if(focusNew&&step.mode==='refresh'&&!manual) consumedFocus.current=focusRequest.token;
       for(let i=0;i<step.ids.length&&!cancelled;i+=15){
        const chunk=step.ids.slice(i,i+15);
        try{
          const {data,error}=await db.functions.invoke('safecube-ais',{
            body:{containerIds:chunk,action:step.mode},signal:controller.signal
          });
          if([401,403].includes(error?.context?.status)){
            for(const id of chunk)records[id]={state:'access_denied'};
            continue;
          }
          if(error||!Array.isArray(data?.items)) throw new Error('AIS');
          for(const row of data.items) if(chunk.includes(row?.id)) records[row.id]=row;
        }catch{
          for(const id of chunk) records[id]={state:step.mode==='cached_positions'?'cache_miss':'request_failed'};
        }
       }
       commit(records);
      }
      if(!cancelled)setBusy(false);
    }
    refresh();
    return()=>{cancelled=true;controller.abort();};
  },[db,accountId,identity,revision,autoRefresh,focusRequest?.token,focusRequest?loading:false]);

  const ships=useMemo(()=>{
    const groups=new Map(), mmsiToImo=new Map();
    for(const c of candidates){
      const r=results?.[c.id];
      if(isPosition(r)&&r.imo&&r.mmsi) mmsiToImo.set(r.mmsi,'imo:'+r.imo);
    }
    for(const c of candidates){
      const r=results?.[c.id];
      if(!isPosition(r))continue;
      const key=shipKey(r,c,mmsiToImo),current=groups.get(key);
      const item={...r,key,name:r.vessel||c.tracking_snapshot?.vessel||c.vessel||'Schip onbekend'};
      if(current){
        item.containers=[...current.containers,c];
        const newer=Date.parse(r.observedAt)>Date.parse(current.observedAt);
        const fresher=r.observedAt===current.observedAt&&current.cached&&!r.cached;
        groups.set(key,newer||fresher?item:{...current,containers:item.containers});
      }else groups.set(key,{...item,containers:[c]});
    }
    return [...groups.values()].sort((a,b)=>a.name.localeCompare(b.name,'nl'));
  },[candidates,results]);
  return {candidates,hasCandidates,busy,setRevision,fetchMode,autoRefresh,results,checked,ships};
}
export {isEligible};
