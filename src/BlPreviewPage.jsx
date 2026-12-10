import React,{useEffect,useRef,useState} from 'react';
import {FileText,ScanLine} from 'lucide-react';
import './bl-preview.css';
const load={digital:()=>import('./generated-bl-preview/digital.js'),ocr:()=>import('./generated-bl-preview/ocr.js')};
export default function BlPreviewPage(){
 const [mode,setMode]=useState('digital');
 const [stage,setStage]=useState(null), [error,setError]=useState(false),[revision,setRevision]=useState(0);
 const frame=useRef(null);
 useEffect(()=>{
  let active=true;setError(false);setStage(null);
  load[mode]().then(m=>{if(active)setStage({mode,html:m.default});},()=>{if(active)setError(true);});
  return()=>{active=false;};
 },[mode]);
 useEffect(()=>{
  function receive(event){
   if(event.source===frame.current?.contentWindow&&event.origin==='null'&&event.data==='tracker:bl-reset')setRevision(r=>r+1);
  }
  window.addEventListener('message',receive);
  return()=>window.removeEventListener('message',receive);
 },[]);
 return <section className="tracker-bl-preview" aria-labelledby="tracker-bl-title">
  <p className="tracker-eyebrow">Inkoop · Privéproef</p>
  <div className="tracker-dashboard-heading"><h1 id="tracker-bl-title">Aanmaken vanuit B/L</h1></div>
  <p>Lees een B/L lokaal uit en controleer het concept. Deze proef maakt geen echte containers aan, slaat niets op en vraagt geen ETA op.</p>
  <nav className="tracker-bl-modes" aria-label="B/L-importmethode">
   <button type="button" className="secondary" aria-pressed={mode==='digital'} onClick={()=>setMode('digital')}><FileText size={17} aria-hidden="true"/>Digitale PDF</button>
   <button type="button" className="secondary" aria-pressed={mode==='ocr'} onClick={()=>setMode('ocr')}><ScanLine size={17} aria-hidden="true"/>Scan of JPG</button>
  </nav>
  {error?<p role="alert">De testpagina kon niet laden. Ververs de tracker en probeer het opnieuw.</p>
   :stage?.mode!==mode?<p role="status">Lokale proef laden…</p>
   :<iframe key={mode+'-'+revision} ref={frame} className="tracker-bl-frame" title={mode==='digital'?'Digitale B/L-proef':'Lokale B/L-OCR-proef'} sandbox="allow-scripts allow-forms" referrerPolicy="no-referrer" srcDoc={stage.html}/>}
 </section>;
}
