import {amount} from './totals.mjs';
function field(items,[x,y,right,dy=2.7]) {
  const box=items.filter(i=>i.x>=x&&i.x<right&&Math.abs(i.y-y)<=dy);
  if(!box.length)return '';
  const row=box.reduce((best,i)=>Math.abs(i.y-y)<Math.abs(best.y-y)?i:best);
  let text='',end=-Infinity;
  for(const a of box.filter(i=>Math.abs(i.y-row.y)<1.9).sort((a,b)=>a.x-b.x)){
    text+=(text&&a.x-end>1?' ':'')+a.text;end=a.x+a.w;
  }
  return text.replace(/\s+/g,' ').trim();
}
const normalized=s=>s.toUpperCase().replace(/[^A-Z0-9]/g,'');
const compact=s=>s.trim().replace(/\s+/g,' ');
const ref=s=>/^[A-Z0-9][A-Z0-9./-]{3,30}$/i.test(s)&&/\d/.test(s)?s:'';
const loc=s=>/^[A-Z][A-Z0-9 ,.'()/-]{1,60}$/i.test(s)&&!/^(?:X{4,}|N\/A)$/i.test(s)?s:'';
const route=s=>{
  const m=s.match(/^(.+?)\s+(?:-\s+|V\s+)?([A-Z0-9-]{2,12})$/i);
  return m&&/\d/.test(m[2])?{vessel:loc(m[1]),voyage:m[2]}:{vessel:'',voyage:''};
};
const carton=s=>{const m=s.replace(/CARTON\(S\)/ig,'CARTONS').match(/^([\d., ]+)\s*(?:CARTON(?:S|\(S\))?|CTNS?)\b/i);return m?amount(m[1],'cartons',true):'';};
const weight=s=>{const m=s.match(/^([\d., ]+)\s*(?:KGS?\.?)?$/i);return m?amount(m[1],'kg',true):'';};
const layouts=[
 {name:'expediteur',markers:[
   [[32,511,78],'VESSEL'],[[168,511,226],'VOYAGENO'],[[302,535,390],'PORTOFLOADING'],[[429,444,516],'GROSSWEIGHTKGS'],[[446,523,512],'BLNO']],
 fields:{bl:[444,499,538],vessel:[33,499,160],voyage:[168,499,250],pol:[303,523,408],pod:[33,475,164]},
 cartons:[259,409,414],weight:[430,421,510]},
 {name:'ONE',markers:[
   [[342,776,439],'BOOKINGNO'],[[467,776,586],'BILLOFLADINGNO'],[[28,548,166],'OCEANVESSELVOYAGENOFLAG'],[[186,548,300],'PORTOFLOADING'],[[451,486,515],'GROSSWEIGHT']],
 fields:{bl:[474,766,588],booking:[340,766,454],route:[27,540,184],pol:[182,539,330,6],pod:[27,512,180]},
 cartons:[250,472.5,340],weight:[451,453.6,520]},
 {name:'HMM',markers:[
   [[300,774,407],'BOOKINGNO'],[[434,774,500],'BLNOHDMU'],[[25,527,198],'OCEANVESSELVOYAGEFLAG'],[[210,527,367],'PORTOFLOADING'],[[414,474,496],'GROSSWEIGHT']],
 fields:{bl:[467,765,577],booking:[304,765,412],route:[25,518,202],pol:[210,518,385],pod:[393,539,571]},
 cartons:[115,437.5,170],weight:[449,454.5,502,3.8]},
 {name:'MSC',markers:[
   [[303,811,448],'BILLOFLADINGNO'],[[23,598.5,205],'VESSELANDVOYAGENOSEECLAUSE89'],[[212,598.5,356],'PORTOFLOADING'],
   [[22,572.5,100],'BOOKINGREF'],[[478,532,522],'GROSSCARGO'],[[484,523.5,519],'WEIGHT']],
 fields:{bl:[454,811,575],booking:[20,559,97],route:[20,588,205],pol:[212,588,358],pod:[212,559,358]},
 cartons:[139,511.7,208],weight:[475,511.7,527]},
];
export function inspectMoreLayouts(page, raw) {
  const [x0,y0,x1,y1]=page.view;
  if(x0!==0||y0!==0||Math.abs(x1-595)>3||Math.abs(y1-842)>3||page.rotate!==0)return null;
  const items=raw.filter(i=>i.str?.trim()).map(i=>({x:i.transform[4],y:i.transform[5],w:i.width,text:i.str.trim()}));
  const read=region=>field(items,region);
  const hits=layouts.filter(l=>l.markers.every(([r,heading])=>normalized(read(r))===heading));
  if(hits.length!==1)return null;
  const l=hits[0], src=Object.fromEntries(Object.entries(l.fields).map(([field,r])=>[field,read(r)]));
  const {vessel,voyage}=src.route?route(src.route):{vessel:loc(src.vessel??''),voyage:/^[a-z0-9-]{2,12}$/i.test(src.voyage??'')?src.voyage:''};
  return {name:l.name, fields:{bl:ref(src.bl??''),booking:ref(src.booking??''),vessel:compact(vessel),voyage,pol:loc(src.pol??''),pod:loc(src.pod??'')},
    total:{cartons:carton(read(l.cartons)),grossKg:weight(read(l.weight))}};
}
