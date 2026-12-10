import {OPS} from 'pdfjs-dist';
// Fingerprint of the empty form background, not of shipment data.
const background='72f9f2e15785aa5bfebd76c35c86ab985f9688416244d21af703b7451631c35a';
const marker=/^job\s*ref\.?\s*no\.?$/i;
const cells={
  bl:[323,745,478,12], vessel:[19,555,155,8], voyage:[164,555,308,8],
  pol:[19,530,155,7], pod:[19,502,155,7]
};
function readCell(items,[left,y,right,height]){
  const t=items.filter(i=>i.x>=left-3&&i.x<right-3&&Math.abs(i.y-y)<=height/2&&i.text.trim());
  if(!t.length||Math.max(...t.map(i=>i.y))-Math.min(...t.map(i=>i.y))>2)return '';
  return t.sort((a,b)=>a.x-b.x).map(i=>i.text.trim()).join(' ').replace(/\s+/g,' ');
}
export async function inspectKnownLayout(page, items) {
  const clean=items.filter(i=>i.str).map(i=>({x:i.transform[4],y:i.transform[5],text:i.str}));
  const [x0,y0,x1,y1]=page.view;
  if(Math.abs(x1-x0-597)>2||Math.abs(y1-y0-842)>2||x0!==0||y0!==0||page.rotate!==0)return null;
  if(!clean.some(i=>i.x>310&&i.x<346&&i.y>711&&i.y<735&&marker.test(i.text.trim())))return null;
  try {
    const ops=await page.getOperatorList();
    const images=ops.argsArray.filter((a,i)=>ops.fnArray[i]===OPS.paintImageXObject&&a[1]===995&&a[2]===1403);
    if(images.length!==1)return null;
    const id=images[0][0];
    const image=page.objs.has(id)?page.objs.get(id):await new Promise(resolve=>{
      const timer=setTimeout(()=>resolve(null),300);
      page.objs.get(id,obj=>{clearTimeout(timer);resolve(obj);});
    });
    if(!image?.data)return null;
    const sha=[...new Uint8Array(await crypto.subtle.digest('SHA-256',image.data))].map(n=>n.toString(16).padStart(2,'0')).join('');
    if(sha!==background)return null;
  }catch{return null;}
  const vals=Object.fromEntries(Object.entries(cells).map(([k,v])=>[k,readCell(clean,v)]));
  const port=/^[a-z][a-z0-9 .,'()/-]{1,34}$/i;
  return {bl:/^[a-z0-9][a-z0-9./-]{3,30}$/i.test(vals.bl)&&/\d/.test(vals.bl)?vals.bl:'',booking:'',
    vessel:port.test(vals.vessel)?vals.vessel:'',voyage:/^[a-z0-9-]{2,12}$/i.test(vals.voyage)&&/\d/.test(vals.voyage)?vals.voyage:'',
    pol:port.test(vals.pol)?vals.pol:'',pod:port.test(vals.pod)?vals.pod:''};
}
