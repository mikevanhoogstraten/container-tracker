export const maritimeOrigins = {Ningbo:'CNNGB',Shanghai:'CNSHA',Tianjin:'CNTJN',Xiamen:'CNXMN'};
export const maritimeSizes=['20GP','40GP','40HQ'];
export function maritimeMonth(rows,origin,date,size){
 const matches=rows.filter(r=>r.origin===origin&&r.week_start?.startsWith(date)&&Number.isFinite(r.containers?.[size]?.typical)&&r.containers[size].typical>0);
 if(!matches.length)return null;
 const value=Math.round(matches.reduce((sum,r)=>sum+r.containers[size].typical,0)/matches.length);
 return {price:value,value,label:'MaritimeFare',detail:matches.map(r=>r.week_start+' · $ '+r.containers[size].typical+' (bron '+(r.source_updated_at||'').slice(0,10)+')').join(' / ')};
}
export function latestMaritime(rows,origin){
 return rows.filter(r=>r.origin===origin).sort((a,b)=>b.week_start.localeCompare(a.week_start))[0]||null;
}
