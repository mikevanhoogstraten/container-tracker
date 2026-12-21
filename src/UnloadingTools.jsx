import React,{useEffect,useRef,useState} from 'react';
import {Download,Mail,X} from 'lucide-react';
import {createUnloadingMail,createUnloadingTxt,outlookMailto,unloadingRows,validRecipients} from './unloading-tools.js';
import './unloading-tools.css';

export function UnloadingProgress({container}){
 const articles=unloadingRows(container);
 if(!articles.length)return null;
 const open=articles.filter(a=>!a.note).length;
 return <small className="tracker-unload-progress">Losinstructies: {articles.length-open} van {articles.length} ingevuld{open>0?' · '+open+' '+(open===1?'staat':'staan')+' nog open':''}</small>;
}

export default function UnloadingTools({db,container}){
 const ref=useRef(null);
 const mounted=useRef(true);
 const [deadline,setDeadline]=useState('');
 const [status,setStatus]=useState('idle');
 const [addresses,setAddresses]=useState([]);
 const [recipients,setRecipients]=useState([]);
 const [notice,setNotice]=useState('');
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[]);
 const articles=unloadingRows(container);
 const mail=createUnloadingMail(container,{href:window.location.href,deadline});
 const to=recipients.join('; ');
 const href=outlookMailto(recipients,mail.subject,mail.body);

 async function show(){
  ref.current?.showModal();
  setNotice('');setStatus('loading');setRecipients([]);
  try{
   const {data,error}=await db.rpc('tracker_unloading_mail_recipients');
   if(error)throw error;
   if(!mounted.current)return;
   const available=validRecipients(data);
   setAddresses(available);setRecipients(available);setStatus('ready');
  }catch{if(mounted.current){setStatus('error');setAddresses([]);}}
 }
 function download(){
  const stamp=new Date();
  const url=URL.createObjectURL(new Blob(['\ufeff',createUnloadingTxt(container,stamp)],{type:'text/plain;charset=utf-8'}));
  const link=document.createElement('a');
  link.href=url;
  link.download='ZNP-Losinstructies-'+String(container.container_number||'container').replace(/[^A-Z0-9-]/gi,'_')+'.txt';
  try{document.body.append(link);link.click();}
  finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),30_000);}
 }
 async function copy(value,caption){
  try{await navigator.clipboard.writeText(value);setNotice(caption+' gekopieerd.');}
  catch{setNotice('Kopiëren lukte niet. Selecteer de tekst en kopieer handmatig.');}
 }
 return <>
   <button className="secondary tracker-unload-request" type="button" disabled={container.archived||!articles.length} onClick={show}><Mail size={17} aria-hidden="true"/> Losinstructies opvragen</button>
   <button className="secondary tracker-unload-export" type="button" onClick={download}><Download size={17} aria-hidden="true"/> Uitdraai (.txt)</button>
  <dialog ref={ref} className="tracker-unload-mail-dialog" aria-label="Losinstructies opvragen">
   <div className="tracker-unload-mail-heading"><h2>Losinstructies opvragen</h2><button className="secondary" type="button" aria-label="Sluiten" onClick={()=>ref.current?.close()}><X size={18}/></button></div>
   <p>Controleer het concept. Je verstuurt het zelf vanuit je mailprogramma.</p>
   <label>Reactie graag vóór (optioneel, Nederlandse tijd)<input type="datetime-local" value={deadline} onChange={e=>setDeadline(e.target.value)}/></label>
   {status==='loading'&&<p role="status">Vertegenwoordigers ophalen…</p>}
   {status==='error'&&<p role="alert">Ontvangers konden niet worden opgehaald. Sluit dit venster en probeer opnieuw.</p>}
   {status==='ready'&&<fieldset>
    <legend>Aan · Vertegenwoordigers</legend>
    {addresses.length===0&&<p>Geen actieve vertegenwoordigers met een bevestigd e-mailadres gevonden.</p>}
    {addresses.map(a=><label key={a}><input type="checkbox" checked={recipients.includes(a)} onChange={e=>{const check=e.target.checked;setRecipients(v=>check?addresses.filter(x=>x===a||v.includes(x)):v.filter(x=>x!==a));}}/> {a}</label>)}
   </fieldset>}
   {status==='ready'&&<label>Geselecteerde adressen<input readOnly value={to}/></label>}
   <label>Onderwerp<input readOnly value={mail.subject}/></label>
   <label>Bericht<textarea readOnly rows={10} value={mail.body}/></label>
   {status==='ready'&&recipients.length>0&&!href&&<p>Dit bericht is te lang voor automatisch openen. Kopieer de adressen, het onderwerp en de tekst naar een nieuw Outlook-bericht.</p>}
   <div className="tracker-unload-mail-buttons">
    {status==='ready'&&<button type="button" className="secondary" disabled={!to} onClick={()=>copy(to,'Adressen')}>Kopieer adressen</button>}
    <button type="button" className="secondary" onClick={()=>copy(mail.subject,'Onderwerp')}>Kopieer onderwerp</button>
    <button type="button" className="secondary" onClick={()=>copy(mail.body,'Bericht')}>Kopieer bericht</button>
    {status==='ready'&&href&&<a href={href} className="tracker-unload-open-mail">Open concept in Outlook</a>}
   </div>
   {notice&&<p role="status">{notice}</p>}
  </dialog>
 </>;
}
