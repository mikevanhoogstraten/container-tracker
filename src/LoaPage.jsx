import {useBoatLoading} from './DesktopBoat.jsx';
import React,{useEffect,useRef,useState} from 'react';
import {Download,FileText,LockKeyhole,Plus,Upload,X} from 'lucide-react';
import {LOA_BUCKET,LOA_TEMPLATE,loaFile,formatLoaDate,loaStatus,loaToday,sortLoas} from './loa-documents.js';
import './loa-page.css';

const statusText={current:'Geldig',soon:'Verloopt binnenkort',expired:'Verlopen'};
const selectFields='id,carrier,file_name,storage_path,expires_on';
async function fetchAll(db,signal){
 const rows=[];
 const size=150;
 for(let from=0;;from+=size){
  const {data,error}=await db.from('tracker_loa_documents').select(selectFields)
   .order('expires_on').order('id').range(from,from+size-1).abortSignal(signal);
  if(error)throw error;
  rows.push(...data);
  if(data.length<size)return rows;
 }
}
export default function LoaPage({db,carriers}){
 const [rows,setRows]=useState([]),[template,setTemplate]=useState(null),[loadError,setLoadError]=useState(false),[templateError,setTemplateError]=useState(false);
 const [loading,setLoading]=useState(true),[reload,setReload]=useState(0),[notice,setNotice]=useState(null);
 useBoatLoading(loading);
 const [busy,setBusy]=useState(false),[formError,setFormError]=useState(''),[choice,setChoice]=useState(''),[date,setDate]=useState('');
 const [downloading,setDownloading]=useState(null),[templateBusy,setTemplateBusy]=useState(false);
 const panel=useRef(null),templateInput=useRef(null),fileInput=useRef(null),saving=useRef(false),replacing=useRef(false);
 const bucket=db.storage.from(LOA_BUCKET);
 useEffect(()=>{
  let active=true;
  const controller=new AbortController();
  setLoading(true);setLoadError(false);setTemplateError(false);
  fetchAll(db,controller.signal).then(result=>{if(active)setRows(result)})
   .catch(()=>{if(active)setLoadError(true)}).finally(()=>{if(active)setLoading(false)});
  db.storage.from(LOA_BUCKET).list('template',{search:'algemeen.docx',limit:5}).then(({data,error})=>{
    if(!active)return;
    if(error){setTemplateError(true);return;}
    setTemplate(data.some(f=>f.name==='algemeen.docx'));
  }).catch(()=>{if(active)setTemplateError(true);});
  return()=>{active=false;controller.abort();};
 },[db,reload]);
 function openForm(){
  setNotice(null);setFormError('');setChoice('');setDate('');
  if(fileInput.current)fileInput.current.value='';
  panel.current?.showModal();
 }
 async function uploadTemplate(event){
  const file=event.target.files?.[0];
  event.target.value='';
  if(!file||replacing.current)return;
  replacing.current=true;setTemplateBusy(true);setNotice(null);
  try{
   const info=loaFile(file,true);
   const {error}=await bucket.upload(LOA_TEMPLATE,file,{upsert:true,contentType:info.contentType,cacheControl:'0'});
   if(error)throw new Error('Het sjabloon kon niet worden opgeslagen. Probeer opnieuw.');
   setTemplate(true);setTemplateError(false);setNotice({text:'Het algemene LOA-sjabloon is opgeslagen.'});
  }catch(e){setNotice({text:e.message||'Het sjabloon kon niet worden opgeslagen.',error:true});}
  finally{replacing.current=false;setTemplateBusy(false);}
 }
 async function saveLoa(event){
  event.preventDefault();if(saving.current)return;
  const values=new FormData(event.currentTarget);
  const carrier=String(choice==='__other__'?(values.get('customCarrier')||''):choice).trim();
  const file=fileInput.current?.files?.[0];
  setFormError('');
  if(!carrier||carrier.length>120||!/^\d{4}-\d{2}-\d{2}$/.test(date)){setFormError('Vul de vervoerder en een geldige einddatum in.');return;}
  saving.current=true;setBusy(true);
  let uploadedPath=null;
  try{
   const info=loaFile(file);
   const path='signed/'+crypto.randomUUID()+'.'+info.extension;
   const uploaded=await bucket.upload(path,file,{contentType:info.contentType,upsert:false,cacheControl:'0'});
   if(uploaded.error)throw new Error('Het bestand kon niet worden geüpload. Probeer opnieuw.');
   uploadedPath=path;
   const stored=await db.from('tracker_loa_documents').insert({carrier,file_name:info.name,storage_path:path,expires_on:date}).select(selectFields).single();
   if(stored.error||!stored.data)throw new Error('De LOA kon niet worden opgeslagen. Probeer opnieuw.');
   setRows(list=>[...list,stored.data]);
   setNotice({text:'LOA opgeslagen voor '+carrier+'.'});
   panel.current?.close();
  }catch(e){
   if(uploadedPath){try{await bucket.remove([uploadedPath]);}catch{}}
   setFormError(e.message||'De LOA kon niet worden opgeslagen.');
  }finally{saving.current=false;setBusy(false);}
 }
 async function download(path,name){
  if(downloading)return;
  setNotice(null);setDownloading(path);
  try{
   const {data,error}=await bucket.download(path);
   if(error||!data)throw new Error();
   const url=URL.createObjectURL(data);
   const link=document.createElement('a');link.href=url;link.download=name;
   document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }catch{setNotice({text:'Het bestand kon niet worden gedownload. Probeer opnieuw.',error:true});}
  finally{setDownloading(null);}
 }
 const today=loaToday();
 const choices=[...new Set(carriers)].sort((a,b)=>a.localeCompare(b,'nl'));
 return <section className="tracker-loa-page" aria-labelledby="loa-title">
  <p className="tracker-eyebrow">Werkruimte / LOA’s</p>
  <div className="tracker-loa-heading"><div><h1 id="loa-title">LOA’s</h1><p>Machtigingen per vervoerder en hun einddatum.</p></div>
   <button type="button" className="secondary tracker-loa-primary" onClick={openForm}><Plus size={17} aria-hidden="true"/>LOA toevoegen</button>
  </div>
  {notice&&<p className={notice.error?'error':'tracker-loa-notice'} role={notice.error?'alert':'status'}>{notice.text}</p>}
  <section className="tracker-loa-template" aria-labelledby="loa-template-title">
   <span className="tracker-loa-icon"><FileText size={20} aria-hidden="true"/></span>
   <div><h2 id="loa-template-title">Algemeen LOA-sjabloon <span>WORD</span></h2>
    <p>{template?'Download een bewerkbare kopie en pas die aan voor de vervoerder.':template===null?'Het sjabloon controleren…':'Nog geen algemeen sjabloon geüpload.'}</p>
   </div>
   <div className="tracker-loa-actions">
    {template&&<button type="button" className="secondary tracker-loa-link" disabled={Boolean(downloading)} onClick={()=>download(LOA_TEMPLATE,'Algemeen-LOA-sjabloon.docx')}><Download size={16} aria-hidden="true"/>Download sjabloon</button>}
    {!templateError&&template!==null&&<button type="button" className="secondary tracker-loa-link" disabled={templateBusy} onClick={()=>templateInput.current?.click()}><Upload size={16} aria-hidden="true"/>{templateBusy?'Uploaden…':template?'Sjabloon vervangen':'Sjabloon uploaden'}</button>}
    <input type="file" hidden ref={templateInput} aria-label="Algemeen LOA-sjabloon kiezen" accept=".docx" onChange={uploadTemplate}/>
   </div>
  </section>
  {templateError&&<p role="alert" className="error">Het algemene sjabloon kon niet worden gecontroleerd. <button type="button" className="secondary" onClick={()=>setReload(n=>n+1)}>Opnieuw proberen</button></p>}
  <div className="tracker-loa-list-head"><h2>Afgesloten LOA’s</h2>{rows.length>0&&<small>Verloopt het eerst bovenaan · Verlopen onderaan</small>}</div>
  {loading&&<p role="status">LOA’s laden…</p>}
  {loadError&&<p className="error" role="alert">Het LOA-overzicht kon niet worden geladen. <button type="button" className="secondary" onClick={()=>setReload(n=>n+1)}>Opnieuw proberen</button></p>}
  {!loading&&!loadError&&(rows.length===0
   ? <div className="tracker-loa-empty">Nog geen afgesloten LOA’s toegevoegd.</div>
   : <div className="tracker-loa-table-wrap"><table className="tracker-loa-table" aria-label="Afgesloten LOA’s"><thead><tr>{['Vervoerder','Bestand','Geldig t/m','Status','Acties'].map(label=><th key={label} scope="col">{label}</th>)}</tr></thead><tbody>
    {sortLoas(rows,today).map(row=>{const state=loaStatus(row.expires_on,today);return <tr key={row.id}><th scope="row">{row.carrier}</th><td>{row.file_name}</td>
     <td><time dateTime={row.expires_on}>{formatLoaDate(row.expires_on)}</time></td><td><span className={'tracker-loa-state '+state}>{statusText[state]}</span></td>
     <td><button type="button" className="secondary tracker-loa-link" disabled={Boolean(downloading)} onClick={()=>download(row.storage_path,row.file_name)} aria-label={'Download '+row.file_name}><Download size={15} aria-hidden="true"/>Download</button></td></tr>;})}
   </tbody></table></div>)}
  <p className="tracker-loa-foot"><LockKeyhole size={14} aria-hidden="true"/>Alleen toegankelijk voor Inkoop.</p>
  <dialog ref={panel} className="tracker-loa-dialog" aria-labelledby="loa-add-title" onCancel={e=>{if(saving.current)e.preventDefault();}}>
   <div className="tracker-loa-dialog-head"><div><h2 id="loa-add-title">LOA toevoegen</h2><p>Sla een afgesloten LOA op bij de juiste vervoerder.</p></div>
    <button type="button" className="secondary tracker-loa-link" disabled={busy} onClick={()=>panel.current?.close()} aria-label="Sluiten"><X size={20} aria-hidden="true"/></button>
   </div>
   <form onSubmit={saveLoa}>
    <label htmlFor="loa-carrier">Vervoerder</label><select id="loa-carrier" required disabled={busy} value={choice} onChange={e=>setChoice(e.target.value)}><option value="">Kies een vervoerder</option>{choices.map(name=><option key={name}>{name}</option>)}<option value="__other__">Andere vervoerder…</option></select>
    {choice==='__other__'&&<><label htmlFor="loa-custom-carrier">Naam van de vervoerder</label><input id="loa-custom-carrier" name="customCarrier" maxLength={120} required disabled={busy}/></>}
    <label htmlFor="loa-date">Geldig t/m</label><input id="loa-date" type="date" min="1900-01-01" max="9999-12-31" required disabled={busy} value={date} onChange={e=>setDate(e.target.value)} aria-describedby="loa-date-help"/>
    <p className="tracker-loa-hint" id="loa-date-help">De laatste dag waarop de LOA geldig is.</p>
    <label htmlFor="loa-file">Afgesloten LOA</label><input id="loa-file" type="file" ref={fileInput} accept=".pdf,.docx" required disabled={busy} aria-describedby="loa-file-help"/>
    <p className="tracker-loa-hint" id="loa-file-help">PDF of Word (.docx), maximaal 15 MB.</p>
    {formError&&<p role="alert" className="error">{formError}</p>}
    <div className="tracker-loa-dialog-actions"><button type="button" className="secondary tracker-loa-link" onClick={()=>panel.current?.close()} disabled={busy}>Annuleren</button>
     <button type="submit" className="secondary tracker-loa-primary" disabled={busy}>{busy?'Opslaan…':'Opslaan'}</button></div>
   </form>
  </dialog>
 </section>;
}
