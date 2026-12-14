export function aisLoadPlan(ids,{selectedId,focusNew=false,manual=false,autoRefresh=false}={}){
 if(manual||(!selectedId&&autoRefresh))return [{mode:'refresh',ids}];
 return [
  {mode:'cached_positions',ids},
  ...(focusNew&&ids.includes(selectedId)?[{mode:'refresh',ids:[selectedId]}]:[]),
 ];
}
