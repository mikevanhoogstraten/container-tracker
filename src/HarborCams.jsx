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
import {useTrackedShips} from './useTrackedShips.js';

function HarborShips({mapRef,...props}){
 const {ships,busy,hasCandidates}=useTrackedShips(props);
 const [count,setCount]=useState(0);
 React.useEffect(()=>{
  const map=mapRef.current;
  const layer=L.layerGroup().addTo(map);
  function draw(){
   layer.clearLayers();
   const visible=ships.filter(s=>map.getBounds().contains([s.lat,s.lng]));
   setCount(visible.length);
   for(const ship of visible){
    const known=Number.isFinite(ship.course)&&ship.course>=0&&ship.course<360;
    const old=ship.cached||Date.now()-Date.parse(ship.observedAt)>3600000;
    const html=known?'<svg viewBox="0 0 32 32" style="transform:rotate('+ship.course+'deg)"><path d="M16 2L28 29L16 23L4 29Z"/></svg>':'<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="10"/></svg>';
    const icon=L.divIcon({className:'harbor-ship'+(old?' harbor-stale':''),html,iconSize:[32,32],iconAnchor:[16,16]});
    const info=document.createElement('div');
    info.textContent=ship.name+' · '+ship.containers.map(c=>c.container_number).join(', ')+' · AIS '+new Date(ship.observedAt).toLocaleString('nl-NL')+(old?' (opgeslagen of ouder dan 1 uur)':'');
    L.marker([ship.lat,ship.lng],{icon,title:ship.name}).bindPopup(info,{autoPan:false,maxWidth:190}).addTo(layer);
   }
  }
  draw();map.on('resize',draw);
  return ()=>{map.off('resize',draw);layer.remove()};
 },[ships,mapRef]);
 const message=props.loading||busy?'AIS laden…':!hasCandidates?'Geen containers onderweg':!ships.length?'Geen AIS-posities beschikbaar':!count?'Geen gevolgde schepen in beeld':count===1?'1 gevolgd schip in beeld':count+' gevolgde schepen in beeld';
 return <div className="harbor-status" role="status">{message}</div>;
}

export default function HarborCams(props){
 const mapRef=useRef(null);
 const [active,setActive]=useState(null);
 const dialog=useRef(null);
 const [ais,setAis]=useState(false);
 const base=useRef(null);
 React.useEffect(()=>{

  const map=L.map(base.current,{zoomControl:false,dragging:false,touchZoom:false,scrollWheelZoom:false,doubleClickZoom:false,keyboard:false,boxZoom:false}).setView([lat,lon],zoom);
  mapRef.current=map;
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(map);
  const observer=new ResizeObserver(()=>map.invalidateSize());
  observer.observe(base.current);
  return ()=>{observer.disconnect();map.remove()};
 },[]);
 return <section className="harbor-cams" aria-label="Havencamera’s Rotterdam">
  <div className="harbor-map">
  <div className="harbor-base" ref={base}/>
  <button type="button" className="harbor-toggle" aria-pressed={ais} onClick={()=>setAis(!ais)}>{ais?'Sluit AIS':'Toon AIS'}</button>
  {cameras.map(([name,id,y,x,offset,high])=>
   <button type="button" key={id} className={'harbor-pin'+(high?' harbor-high':'')}
    style={{left:'calc(50% + '+((x-lon)*scale/360)+'px)',top:'calc(50% + '+(north(lat)-north(y))+'px)','--shift':offset+'px'}}
    onClick={()=>{setActive({name,id});dialog.current.showModal()}}>
    <Video size={21}/><span>{name}</span>
   </button>)}
  </div>
  {ais&&<HarborShips mapRef={mapRef} {...props}/>}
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
