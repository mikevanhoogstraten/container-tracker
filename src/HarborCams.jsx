import React,{useState,useRef} from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {Video,X,ExternalLink} from 'lucide-react';
import './harbor-cams.css';

// Port of Rotterdam webcam map, with an approximate town centre point for HvH.
const cameras=[
 ['Amazonehaven West','M09NaBVPjAI',51.947022,4.042597,26,0],
 ['Nieuwe Waterweg','_KVWehizoNU',51.97753,4.09647,-41,0],
 ['Hoek van Holland','_pGIJmXxAHk',51.97962,4.11926,0,1],
];
const lat=51.964,lon=4.082,zoom=12;
const scale=256*2**zoom;
const north=y=>Math.asinh(Math.tan(y*Math.PI/180))*scale/(2*Math.PI);
const mapUrl='https://embed.myshiptracking.com/embed?myst&zoom='+zoom+'&lat='+lat+'&lng='+lon+
 '&show_menu=false&show_names=false&ref='+encodeURIComponent(location.origin+location.pathname);

export default function HarborCams(){
 const [active,setActive]=useState(null);
 const dialog=useRef(null);
 const [ais,setAis]=useState(true);
 const base=useRef(null);
 React.useEffect(()=>{
  if(ais)return;
  const map=L.map(base.current,{zoomControl:false,dragging:false,touchZoom:false,scrollWheelZoom:false,doubleClickZoom:false,keyboard:false,boxZoom:false}).setView([lat,lon],zoom);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(map);
  const observer=new ResizeObserver(()=>map.invalidateSize());
  observer.observe(base.current);
  return ()=>{observer.disconnect();map.remove()};
 },[ais]);
 return <section className="harbor-cams" aria-label="Havencamera’s Rotterdam">
  {/* Fixed viewport keeps the pins registered to the embedded Leaflet map. */}
  {ais?<iframe className="harbor-ais" title="Scheepvaart via MyShipTracking" tabIndex={-1} inert={true} src={mapUrl}/>:<div className="harbor-base" ref={base}/>}
  <button type="button" className="harbor-toggle" onClick={()=>setAis(!ais)}>{ais?'Zonder AIS':'Toon AIS'}</button>
  {cameras.map(([name,id,y,x,offset,high])=>
   <button type="button" key={id} className={'harbor-pin'+(high?' harbor-high':'')}
    style={{left:'calc(50% + '+((x-lon)*scale/360)+'px)',top:'calc(50% + '+(north(lat)-north(y)-(ais?9:0))+'px)','--shift':offset+'px'}}
    onClick={()=>{setActive({name,id});dialog.current.showModal()}}>
    <Video size={21}/><span>{name}</span>
   </button>)}
  <dialog ref={dialog} className="harbor-player" aria-label={active?.name||'Livestream'} onClose={()=>setActive(null)}
   onClick={e=>{if(e.target===dialog.current)dialog.current.close()}}>
   {active&&<div>
    <header><strong>{active.name}</strong><button type="button" aria-label="Sluiten" onClick={()=>dialog.current.close()}><X size={21}/></button></header>
    <iframe title={active.name} src={'https://www.youtube-nocookie.com/embed/'+active.id+'?autoplay=1&mute=1&playsinline=1'} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"/>
    <a target="_blank" rel="noopener noreferrer" href={'https://www.youtube.com/watch?v='+active.id}>Open in YouTube <ExternalLink size={15}/></a>
   </div>}
  </dialog>
 </section>;
}
