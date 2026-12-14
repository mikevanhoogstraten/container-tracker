const dateOrder=(a,b)=>(a||'')===(b||'')?0:!a?1:!b?-1:a.localeCompare(b);
export function compareDashboardContainers(a,b){
 const byEta=dateOrder(a.eta,b.eta);
 if(byEta)return byEta;
 if(a.eta&&b.eta){
  const byUnloading=dateOrder(a.unloading_date,b.unloading_date);
  if(byUnloading)return byUnloading;
 }
 return String(a.container_number).localeCompare(String(b.container_number),'nl');
}
