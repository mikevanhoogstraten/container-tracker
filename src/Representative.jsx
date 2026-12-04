import React,{useEffect,useMemo,useRef,useState} from 'react';
import {ArrowRight, Box, Search, X} from 'lucide-react';
import {articleMatches} from './article-search.js';
export const port=c=>c.tracking_snapshot?.pod||'Haven onbekend';
export function UnloadingNote({line,save}){
 const value=line.unloading_instructions||'';
 const [draft,setDraft]=useState(value),[status,setStatus]=useState(null),[busy,setBusy]=useState(false);
 const saved=useRef(value);
 useEffect(()=>{setDraft(previous=>previous===saved.current?value:previous);saved.current=value},[value]);
 const dirty=draft!==value;
 return <form className="tracker-unload-note" onSubmit={async e=>{
  e.preventDefault();if(!dirty||busy)return;setBusy(true);setStatus(null);
  try{await save(line.id,draft);setStatus({text:'Opgeslagen.'})}
  catch{setStatus({error:true,text:'Niet opgeslagen. Probeer het opnieuw.'})}finally{setBusy(false)}
 }}>
  <label htmlFor={'unload-'+line.id}>Losinstructies <span className="tracker-note-id">· {line.article_number}</span></label>
  <textarea id={'unload-'+line.id} rows={2} placeholder="Bijv. 10.000 stuks uitleveren, rest op voorraad" value={draft} disabled={busy} onChange={e=>{setDraft(e.target.value);setStatus(null)}}/>
  <div className="tracker-unload-actions"><button type="submit" className="secondary" disabled={!dirty||busy}>{busy?'Opslaan…':'Losinstructies opslaan'}</button>{status&&<span role={status.error?'alert':'status'}>{status.text}</span>}</div>
 </form>;
}
export function RepresentativeSearch({containers,query,setQuery,loading,onDetails,formatDate}){
 const matches=useMemo(()=>articleMatches(containers,query),[containers,query]);
 const input=useRef(null);
 return <section className={'tracker-rep-search'+(query.trim()?' has-query':'')} aria-labelledby="rep-search-title">
  <div className="tracker-rep-search-inner">
   <span className="tracker-brand-mark" aria-hidden="true"><Search size={25}/></span>
   <p className="tracker-eyebrow">Vertegenwoordigers</p>
   <h1 id="rep-search-title">Wanneer komt je artikel aan?</h1>
   <div className="tracker-rep-input"><Search size={22} aria-hidden="true"/><input ref={input} type="search" aria-label="Zoek op artikelnummer" autoComplete="off" autoCorrect="off" autoCapitalize="characters" spellCheck={false} placeholder="Zoek op artikelnummer" value={query} onChange={e=>setQuery(e.target.value)}/>
    {query&&<button type="button" className="secondary" aria-label="Zoekopdracht wissen" onClick={()=>{setQuery('');input.current?.focus()}}><X size={18}/></button>}
   </div>
   {!query.trim()&&<p>Typ een artikelnummer om te zien in welke containers het zit.</p>}
  </div>
  {query.trim()&&<div className="tracker-rep-results">
   <p role="status">{loading?'Containers laden…':matches.length?matches.length+(matches.length===1?' container gevonden':' containers gevonden'):'Geen actieve containers met dit artikelnummer.'}</p>
   {matches.map(({container:c,items})=><article key={c.id} className="tracker-rep-result">
    <div><small>Verwachte aankomst in de haven</small><strong className="tracker-rep-eta">{c.eta?formatDate(c.eta):'Nog geen ETA'}</strong><p>{port(c)} · {c.container_number}</p></div>
    <div className="tracker-rep-articles">{items.map(a=><div key={a.id}><Box size={15} aria-hidden="true"/> <span><b>{a.article_number}</b>{a.description?' · '+a.description:''}</span></div>)}</div>
    <button type="button" className="secondary" aria-label={'Details '+c.container_number} onClick={()=>onDetails(c.id)}><ArrowRight size={17} aria-hidden="true"/> Details</button>
   </article>)}
  </div>}
 </section>;
}
