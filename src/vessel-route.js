const norm=s=>typeof s==='string'?s.trim().replace(/\s+/g,' ').toUpperCase():'';
const rad=n=>n*Math.PI/180;
function nauticalMiles(a,b){
 const s=Math.sin(rad(b.lat-a.lat)/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(rad(b.lng-a.lng)/2)**2;
 return 6880*Math.asin(Math.min(1,Math.sqrt(Math.max(0,s))));
}
export function acceptsRoute(route,ship){
 if(!route||route.source!=='Tracking One'||!ship||!Array.isArray(route.points)||!/^\d{7}$/.test(String(route.imo)))return false;
 if(ship.imo)return String(route.imo)===String(ship.imo);
 return !!norm(ship.name)&&norm(route.vessel)===norm(ship.name);
}
export function routeSegments(points){
 const out=[];let segment=[],previous=null;
 for(const p of points){
  if(!Number.isFinite(p?.lat)||Math.abs(p.lat)>90||!Number.isFinite(p.lng)||Math.abs(p.lng)>180||!Number.isFinite(Date.parse(p.at)))continue;
  const hours=previous?(Date.parse(p.at)-Date.parse(previous.at))/3600000:0;
  if(previous&&(hours<=0||hours>12||Math.abs(p.lng-previous.lng)>180||nauticalMiles(p,previous)>45*hours)){
   if(segment.length>1)out.push(segment);
   segment=[];
  }
  segment.push([p.lat,p.lng]);previous=p;
 }
 if(segment.length>1)out.push(segment);
 return out;
}
