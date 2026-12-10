function pick(items, x, y, right, dx=3, dy=2.25) {
  const segments=items.filter(i=>i.text.trim()&&i.x>=x-dx&&i.x<right&&Math.abs(i.y-y)<=dy)
    .sort((a,b)=>a.x-b.x);
  if(!segments.length||Math.max(...segments.map(i=>i.y))-Math.min(...segments.map(i=>i.y))>2)return '';
  let text='', end=-Infinity;
  for(const s of segments){text+=(text&&s.x-end>1?' ':'')+s.text.trim();end=s.x+s.w;}
  return text;
}
const isRef=v=>/^[a-z0-9][a-z0-9./-]{3,30}$/i.test(v)&&/\d/.test(v);
const isName=v=>/^[a-z][a-z0-9 .,'()/-]{1,39}$/i.test(v);
export function inspectColumnsLayout(page, raw) {
  const [x0,y0,x1,y1]=page.view;
  if(x0!==0||y0!==0||Math.abs(x1-595)>2||Math.abs(y1-842)>2||page.rotate!==0)return null;
  const items=raw.filter(i=>i.str).map(i=>({x:i.transform[4],y:i.transform[5],w:i.width,text:i.str}));
  const read=(...args)=>pick(items,...args);
  const marker=(value, pattern)=>pattern.test(value.replace(/\s+/g,''));
  if(!marker(read(493,800,540),/^SCACMAEU$/i)
    ||!marker(read(493,782,513),/^B\/LNo\.?$/i)
    ||!marker(read(302,769,358,3,4),/^BookingNo\.?$/i)
    ||!marker(read(36,630,111),/^Vessel\(seeclause1\+19\)$/i)
    ||!marker(read(160,630,210),/^VoyageNo\.?$/i)
    ||!marker(read(35,603,129),/^PortofLoading$/i)
    ||!marker(read(160,604,267),/^PortofDischarge$/i)
    ||!marker(read(412,571,472,3,5),/^Weight$/i)
    ||!marker(read(501,571,564,3,5),/^Measurement$/i)) return null;
  const bl=read(513,780,576), booking=read(302,759,409), vessel=read(36,621.5,145),
    voyage=read(160,622,231),pol=read(35,595,145),pod=read(160,595.6,275);
  return {bl:isRef(bl)?bl:'',booking:isRef(booking)?booking:'',vessel:isName(vessel)?vessel:'',
    voyage:/^[a-z0-9-]{2,12}$/i.test(voyage)&&/\d/.test(voyage)?voyage:'',
    pol:isName(pol)?pol:'',pod:isName(pod)?pod:''};
}
