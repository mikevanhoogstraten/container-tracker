import React,{createContext,useCallback,useContext,useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {useDesktopLayout} from './desktop-layout.js';
import boatImage from './assets/Trump-piratenboot.webp';
import './desktop-boat.css';
const BusyContext=createContext(null);
const IDLE_MS=60_000;
const events=['pointermove','pointerdown','keydown','wheel','touchstart','focusin'];
const random=(a,b)=>a+Math.random()*(b-a);
function makeCrossing(forceIdleMotion=false){
 const w=window.innerWidth,h=window.innerHeight;
 const imageW=Math.min(250,.25*w),imageH=imageW*246/516;
 const margin=imageW+14,vertical=imageH+14;
 const x=()=>random(w*.1,w*.9), y=()=>random(h*.14,h*.78);
 const edges=[()=>[-margin,y()],()=>[w+(forceIdleMotion?14:margin),y()],()=>[x(),-vertical],()=>[x(),h+(forceIdleMotion?14:vertical)]];
 const a=Math.floor(Math.random()*4);
 const b=(a+1+Math.floor(Math.random()*3))%4;
 const [x0,y0]=edges[a](),[x1,y1]=edges[b]();
 const seconds=Math.hypot(x1-x0,y1-y0)/36;
 return {style:{'--boat-x0':x0+'px','--boat-y0':y0+'px','--boat-x1':x1+'px','--boat-y1':y1+'px','--boat-duration':seconds+'s','--boat-direction':x1<x0?-1:1}};
}
export function useBoatLoading(busy){
 const change=useContext(BusyContext);
 useEffect(()=>{
  if(!change||!busy)return;
  change(1);
  return ()=>change(-1);
 },[busy,change]);
}
export function BoatLoadingText({children}){
 useBoatLoading(true);
 return <p role="status">{children}</p>;
}
export default function DesktopBoat({busy=false,forceIdleMotion=false,children}){
 const desktop=useDesktopLayout();
 const [loading,setLoading]=useState(0),[crossing,setCrossing]=useState(null);
 const change=useCallback(delta=>setLoading(n=>n+delta),[]);
 const cruising=useRef(false),serial=useRef(0);
 useEffect(()=>{
  if(!desktop)return;
  const reduce=window.matchMedia('(prefers-reduced-motion: reduce)');
  let timeout,lastPointer;
  function reset(event){
   // Remote Desktop can repeat mousemove notifications without moving the pointer.
   if(forceIdleMotion&&event?.type==='pointermove'){
    const next=[event.clientX,event.clientY];
    if(lastPointer&&lastPointer[0]===next[0]&&lastPointer[1]===next[1])return;
    lastPointer=next;
   }
   resetTimer();
  }
  function resetTimer(){
   clearTimeout(timeout);
   if(cruising.current){cruising.current=false;setCrossing(null)}
   if(document.visibilityState!=='visible'||(!forceIdleMotion&&reduce.matches))return;
   timeout=setTimeout(()=>{
    if(document.visibilityState!=='visible'||(!forceIdleMotion&&reduce.matches))return;
    if(document.querySelector('dialog[open]')){reset();return;}
    cruising.current=true;
    setCrossing({...makeCrossing(forceIdleMotion),id:++serial.current});
   },IDLE_MS);
  }
  for(const name of events)window.addEventListener(name,reset,{passive:true,capture:true});
  window.addEventListener('blur',reset);window.addEventListener('resize',reset);
  document.addEventListener('visibilitychange',reset);
  reduce.addEventListener('change',reset);
  reset();
  return ()=>{
   clearTimeout(timeout);
   for(const name of events)window.removeEventListener(name,reset,true);
   window.removeEventListener('blur',reset);window.removeEventListener('resize',reset);
   document.removeEventListener('visibilitychange',reset);
   reduce.removeEventListener('change',reset);
   cruising.current=false;setCrossing(null);
  };
 },[desktop,forceIdleMotion]);
 return <BusyContext.Provider value={desktop?change:null}>
  {children}
  {desktop&&createPortal(crossing
   ? <div className={'tracker-boat-overlay'+(forceIdleMotion?' tracker-boat-force-motion':'')} aria-hidden="true">
     <div key={crossing.id} className="tracker-boat-crossing" style={crossing.style} onAnimationEnd={e=>{
      if(e.target===e.currentTarget&&cruising.current)setCrossing({...makeCrossing(forceIdleMotion),id:++serial.current});
     }}><img decoding="async" src={boatImage} alt="" draggable="false"/></div>
    </div>
   : (busy||loading>0)&&<img decoding="async" fetchPriority="low" className="tracker-boat-loading" src={boatImage} alt="" aria-hidden="true" draggable="false"/>,document.body)}
 </BusyContext.Provider>;
}
