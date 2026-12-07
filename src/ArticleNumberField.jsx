import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';

export default function ArticleNumberField({client,line,setLine,setError,desktop,resetVersion=0,disabled=false}){
 const input=useRef(null),active=useRef(null);
 const [request,setRequest]=useState(null),[options,setOptions]=useState([]);
 const lastReset=useRef(resetVersion);
 useLayoutEffect(()=>{
  if(lastReset.current===resetVersion)return;
  lastReset.current=resetVersion;
  active.current=null;
  setRequest(null);
  setOptions([]);
  input.current?.focus({preventScroll:true});
 },[resetVersion]);
 function search(value){
  const next=value.trim()?{query:value.trim()}:null;
  active.current=next;
  setOptions([]);
  setRequest(next);
  setLine(previous=>({...previous,article_number:value}));
 }
 function choose(code){
  const article=options.find(option=>option.article_code===code);
  if(!article)return;
  // Programmatically filling the field is not a new search.
  active.current=null;
  setRequest(null);
  setOptions([]);
  setLine(previous=>({...previous,article_number:article.article_code,description:article.description||''}));
  // Removing the focused list must not reset Tab navigation to the top of the page.
  if(desktop)input.current?.focus({preventScroll:true});
 }
 useEffect(()=>{
  if(!request)return;
  let cancelled=false;
  const isCurrent=()=>!cancelled&&active.current===request;
  const timer=setTimeout(async()=>{
   try{
    const {query}=request;
    const {data,error}=await client.from('article_catalog').select('article_code,description,execution')
     .ilike('article_code',query+'%').order('article_code').limit(12);
    if(!isCurrent())return;
    if(error){setError('Artikelzoekfunctie: '+error.message);return}
    const matches=data||[];
    setOptions(matches);
    const exact=matches.find(article=>article.article_code.toLocaleLowerCase('nl')===query.toLocaleLowerCase('nl'));
    if(exact)setLine(previous=>previous.article_number.trim()===query?{...previous,description:exact.description||previous.description}:previous);
   }catch(error){if(isCurrent())setError('Artikelzoekfunctie: '+error.message)}
  },250);
  return()=>{cancelled=true;clearTimeout(timer)};
 },[client,request,setLine,setError]);
 return <div className="tracker-article-lookup">
  <label>Artikelnummer<input ref={input} disabled={disabled} required value={line.article_number} onChange={event=>search(event.target.value)} placeholder="Typ artikelcode"/></label>
  {options.length>0&&<select disabled={disabled} aria-label="Artikelsuggesties" size={Math.min(6,options.length+1)} value="" onChange={event=>choose(event.target.value)}>
   <option value="">Kies gevonden artikel...</option>
   {options.map(article=><option key={article.article_code} value={article.article_code}>{article.article_code} — {article.description}</option>)}
  </select>}
 </div>;
}
