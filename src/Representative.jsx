import {nextRepresentativeHeading,representativeQuoteStorage} from "./representative-headings.js";
import React,{useEffect,useId,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {ArrowRight, Box, Pencil, Plus, Search, X} from 'lucide-react';
import {articleMatches,formatSearchQuantity} from './article-search.js';
export const port=c=>c.tracking_snapshot?.pod||'Haven onbekend';
export function UnloadingNote({line,save,onSaved,onCancel}){
 const noteId=useId();
 const value=line.unloading_instructions||'';
 const [draft,setDraft]=useState(value),[status,setStatus]=useState(null),[busy,setBusy]=useState(false);
 const saved=useRef(value);
 useEffect(()=>{setDraft(previous=>previous===saved.current?value:previous);saved.current=value},[value]);
 const dirty=draft!==value;
 return <form className="tracker-unload-note" onSubmit={async e=>{
  e.preventDefault();if(!dirty||busy)return;setBusy(true);setStatus(null);
  try{await save(line.id,draft);if(onSaved)onSaved();else setStatus({text:'Opgeslagen.'})}
  catch{setStatus({error:true,text:'Niet opgeslagen. Probeer het opnieuw.'})}finally{setBusy(false)}
 }}>
  <label htmlFor={noteId}>Losinstructies <span className="tracker-note-id">· {line.article_number}</span></label>
  <textarea id={noteId} autoFocus={!!onCancel} rows={2} placeholder="Bijv. 10.000 stuks uitleveren, rest op voorraad" value={draft} disabled={busy} onChange={e=>{setDraft(e.target.value);setStatus(null)}}/>
  <div className="tracker-unload-actions"><button type="submit" className="secondary" disabled={!dirty||busy}>{busy?'Opslaan…':'Losinstructies opslaan'}</button>{onCancel&&<button type="button" className="secondary" onClick={onCancel} disabled={busy}>Annuleren</button>}{status&&<span role={status.error?'alert':'status'}>{status.text}</span>}</div>
 </form>;
}
export function InlineUnloadingNote({line,save}){
 const [editing,setEditing]=useState(false),[announce,setAnnounce]=useState('');
 const trigger=useRef(null),restoreFocus=useRef(false);
 const hasNote=Boolean(line.unloading_instructions?.trim());
 useEffect(()=>{
  if(!editing&&restoreFocus.current){restoreFocus.current=false;trigger.current?.focus()}
 },[editing]);
 function close(){
  restoreFocus.current=true;
  setEditing(false);
 }
 return <div className="tracker-inline-note">
  {editing
   ? <UnloadingNote line={line} save={save} onCancel={close} onSaved={()=>{setAnnounce('Losinstructies opgeslagen.');close()}}/>
   : <div className="tracker-inline-note-content">
      {hasNote&&<span className="tracker-inline-note-text">{line.unloading_instructions}</span>}
      <button ref={trigger} type="button" className="secondary tracker-inline-note-button"
        aria-label={`Losinstructies ${hasNote?'bewerken':'toevoegen'} voor ${line.article_number}`}
        title={hasNote?'Losinstructies bewerken':undefined}
        onClick={()=>{setAnnounce('');setEditing(true)}}>
        {hasNote?<Pencil size={15} aria-hidden="true"/>:<><Plus size={15} aria-hidden="true"/>Toevoegen</>}
      </button>
     </div>}
  {announce&&<span role="status" className="tracker-note-announcement">{announce}</span>}
 </div>;
}
function RepresentativeQuote({db}){
 const [quote,setQuote]=useState(null);
 useEffect(()=>{
  let active=true,timer;
  const previous={current:null};
  db.from('representative_quotes').select('id,quote,author').order('id').then(({data,error})=>{
   if(!active||error||!data?.length)return;
   const storage=representativeQuoteStorage();
   const show=animated=>{
    const item=nextRepresentativeHeading(data,storage,Math.random,previous.current);
    previous.current=item.id;
    setQuote({item,animated});
   };
   show(false);
   timer=window.setInterval(()=>{
    if(document.visibilityState==='visible')show(true);
   },10_000);
  }).catch(()=>{});
  return ()=>{active=false;window.clearInterval(timer)};
 },[db]);
 if(!quote)return null;
 return <h1 className="tracker-rep-quote">
  <span key={quote.item.id} className={quote.animated?'tracker-rep-quote-enter':undefined}>
   {quote.item.quote}{' '}<span className="tracker-rep-quote-author">– {quote.item.author}</span>
  </span>
 </h1>;
}
export function RepresentativeSearch({db,containers,query,setQuery,loading,hasLoadError,onDetails,formatDate,renderEtaStatus}){
 const matches=useMemo(()=>articleMatches(containers,query),[containers,query]);
 const input=useRef(null),center=useRef(null);
 const hasQuery=Boolean(query.trim());
 useLayoutEffect(()=>{
  if(hasQuery||!window.visualViewport||!center.current)return;
  const viewport=window.visualViewport,element=center.current;
  const update=()=>{
   // Don't make the field chase the user while they pinch-zoom.
   const normal=viewport.scale===1;
   element.style.setProperty('--rep-visible-x',normal?viewport.offsetLeft+viewport.width/2+'px':'');
   element.style.setProperty('--rep-visible-y',normal?viewport.offsetTop+viewport.height/2+'px':'');
   element.style.setProperty('--rep-visible-width',normal?viewport.width+'px':'');
  };
  update();
  viewport.addEventListener('resize',update);
  viewport.addEventListener('scroll',update);
  return ()=>{
   viewport.removeEventListener('resize',update);
   viewport.removeEventListener('scroll',update);
   for(const name of ['--rep-visible-x','--rep-visible-y','--rep-visible-width'])element.style.removeProperty(name);
  };
 },[hasQuery]);
 return <section className={'tracker-rep-search'+(hasQuery?' has-query':'')} aria-label="Artikelen zoeken">
  <div ref={center} className="tracker-rep-search-inner">
   <RepresentativeQuote db={db}/>
   <div className="tracker-rep-input"><Search size={22} aria-hidden="true"/><input ref={input} type="search" aria-label="Zoek op artikelnummer" autoComplete="off" autoCorrect="off" autoCapitalize="characters" spellCheck={false} placeholder="Gert, hier typen" value={query} onChange={e=>setQuery(e.target.value)}/>
    {query&&<button type="button" className="secondary" aria-label="Zoekopdracht wissen" onClick={()=>{setQuery('');input.current?.focus()}}><X size={18}/></button>}
   </div>
  </div>
  {query.trim()&&<div className="tracker-rep-results">
   <p role="status">{loading?'Containers laden…':matches.length?matches.length+(matches.length===1?' container gevonden':' containers gevonden'):hasLoadError?null:'container overboord gevallen.'}</p>
   {matches.map(({container:c,items})=><article key={c.id} className="tracker-rep-result">
    <div><small>Verwachte aankomst in de haven</small><strong className="tracker-rep-eta">{c.eta?formatDate(c.eta):'Nog geen ETA'} {renderEtaStatus?.(c)}</strong><p>{port(c)} · {c.container_number}</p>
     <p className="tracker-rep-unloading">{c.unloading_date?<>Losdatum: <time dateTime={c.unloading_date}>{formatDate(c.unloading_date)}</time></>:'losdatum nog niet bekend'}</p>
    </div>
    <div className="tracker-rep-articles">{items.map(a=><div key={a.id}><Box size={15} aria-hidden="true"/><div className="tracker-rep-article-info"><span><b>{a.article_number}</b>{a.description?' · '+a.description:''}</span><strong className="tracker-rep-article-qty">{formatSearchQuantity(a.quantity)}</strong></div></div>)}</div>
    <button type="button" className="secondary tracker-open-details" aria-label={'Details '+c.container_number} onClick={()=>onDetails(c.id)}><ArrowRight size={17} aria-hidden="true"/> Details</button>
   </article>)}
  </div>}
 </section>;
}
