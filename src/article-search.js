const normalize=value=>String(value??'').trim().toLocaleUpperCase('nl');
export function articleMatches(containers,query){
 const q=normalize(query);if(!q)return [];
 return containers.filter(c=>!c.archived).flatMap(container=>{
  const items=(container.container_suppliers||[]).flatMap(s=>s.article_lines||[]).filter(a=>normalize(a.article_number).includes(q));
  return items.length?[{container,items}]:[];
 }).sort((a,b)=>(a.container.eta||'9999-12-31').localeCompare(b.container.eta||'9999-12-31')||a.container.container_number.localeCompare(b.container.container_number,'nl'));
}
