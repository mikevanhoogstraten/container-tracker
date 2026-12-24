import {createPortal} from 'react-dom';
import DesktopBoat,{BoatLoadingText,useBoatLoading} from './DesktopBoat.jsx';
import {compareDashboardContainers} from './dashboard-order.js';
import CambayExport from './CambayExport.jsx';
import UnloadingTools,{UnloadingProgress} from './UnloadingTools.jsx';
import {readUnloadingLink} from './unloading-tools.js';
import {aisCacheKey,writeAisCache} from './ais-cache.js';
import React,{useEffect,useMemo,useRef,useState} from 'react';import{createRoot}from'react-dom/client';import{createClient}from'@supabase/supabase-js';import { Archive, ArrowUpRight, Box, Check, Copy, ExternalLink, FileText, Globe2, House, ChevronLeft, ChevronRight, ClipboardList, LayoutDashboard, LogOut, Menu, Plus, Search, Ship, X } from 'lucide-react';import './style.css';
import CarrierBrand,{CarrierCardMark} from './CarrierBrand.jsx';
import {carrierBrand} from './carrier-brand.js';
import LoaPage from './LoaPage.jsx';
import {RepresentativeSearch,UnloadingNote,InlineUnloadingNote,port} from './Representative.jsx';
import './mobile-roles.css';
import {VoyageFields,currentVoyageSchedule} from './VoyageFields.jsx';
import {emptyContainerDraft,containerValues,saveAndStartEta} from './create-container.js';
import DeleteContainerDialog from './DeleteContainerDialog.jsx';
import {deleteActiveContainer} from './delete-container.js';
import './theme.css';
import {useDesktopLayout} from './desktop-layout.js';
import './desktop-layout.css';
import './desktop-mocha.css';
import './flat-mocha.css';
import ArticleNumberField from './ArticleNumberField.jsx';
import ContainerDetailField from './ContainerDetailField.jsx';
import {isCambaySupplier} from './container-detail-fields.js';
import {createLoginSessionStorage} from './login-session.js';
import {watchIphoneResume} from './iphone-resume.js';
import './login-session.css';
import './testv2.css';
import './quiet-dashboard.css';
import {Calendar,Info} from 'lucide-react';
const url=import.meta.env.VITE_SUPABASE_URL,key=import.meta.env.VITE_SUPABASE_ANON_KEY;
const loginSession=url&&key?createLoginSessionStorage(url):null;
const db=loginSession?createClient(url,key,{auth:{storageKey:loginSession.storageKey,storage:loginSession.storage}}):null;
const WorldMap=React.lazy(()=>import('./WorldMap.jsx'));
const BlPreviewPage=React.lazy(()=>import('./BlPreviewPage.jsx'));
const CommodityPrices=React.lazy(()=>import('./CommodityPrices.jsx'));
const PaperPrices=React.lazy(()=>import('./PaperPrices.jsx'));
const FreightTrend=React.lazy(()=>import('./FreightTrend.jsx'));
const BL_PREVIEW='bl-preview';
const QUIET_DASHBOARD='quiet-dashboard';

const LOS_CALENDAR='los-calendar';
const losNumber=new Intl.NumberFormat('nl-NL');
const losDateFormat=new Intl.DateTimeFormat('nl-NL',{timeZone:'UTC',day:'numeric',month:'short'});
const losWeekdays=['Maandag','Dinsdag','Woensdag','Donderdag','Vrijdag','Zaterdag','Zondag'];
function losToday(now=new Date()){
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
 const get=type=>parts.find(p=>p.type===type)?.value;
 return Date.UTC(Number(get('year')),Number(get('month'))-1,Number(get('day')));
}
function losMonday(day){
 const d=new Date(day);
 return day-((d.getUTCDay()+6)%7)*86400000;
}
function losDateKey(day){return new Date(day).toISOString().slice(0,10)}
function losPlannedDate(c){
 const value=String(c.unloading_date??'');
 if(!c.unloading_planned||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;
 const day=Date.parse(value+'T00:00:00Z');
 return Number.isFinite(day)&&losDateKey(day)===value?value:null;
}
function losCartons(c){
 const v=c.total_cartons;
 if(v==null||String(v).trim()==='')return null;
 const n=Number(v);
 return Number.isSafeInteger(n)&&n>=0?n:null;
}
function losTotals(rows){
 return rows.reduce((a,c)=>{const n=losCartons(c);if(n===null)a.unknown++;else a.cartons+=n;return a},{cartons:0,unknown:0});
}
function losWeekData(containers,monday){
 const active=containers.filter(c=>!c.archived);
 const sort=(a,b)=>String(a.container_number??'').localeCompare(String(b.container_number??''),'nl');
 const days=Array.from({length:7},(_,i)=>{
  const day=monday+i*86400000,key=losDateKey(day);
  const rows=active.filter(c=>losPlannedDate(c)===key).sort(sort);
  return {day,key,rows,...losTotals(rows)};
 });
 const planned=days.flatMap(d=>d.rows);
 return {days,planned,...losTotals(planned),unplanned:active.filter(c=>!losPlannedDate(c)).sort(sort)};
}

const ARTICLE_HOVER_DASHBOARD='article-hover-dashboard';
const ARTICLE_TIP_ID='tracker-article-hover-tip';
const articleTipNumber=new Intl.NumberFormat('nl-NL');
function articleTipQuantity(value){
 if(value==null||String(value).trim()===''||!Number.isFinite(Number(value)))return 'Niet bekend';
 return articleTipNumber.format(Number(value))+' stuks';
}
function ArticleHoverGrid({children}){
 const grid=useRef(null),tip=useRef(null);
 useEffect(()=>{
  const scope=grid.current,popup=tip.current;
  if(!scope||!popup)return;
  const sku=popup.querySelector('[data-tip-sku]'),description=popup.querySelector('[data-tip-desc]'),pack=popup.querySelector('[data-tip-pack]'),qty=popup.querySelector('[data-tip-qty]');
  let active=null,point=null,frame=0,w=0,h=0;
  const find=node=>node instanceof Element?node.closest('[data-article-tip]'):null;
  function hide(){if(frame)cancelAnimationFrame(frame);frame=0;active=null;popup.hidden=true}
  function position(){
   if(popup.hidden||!point)return;
   if(!active?.isConnected){hide();return}
   const x=point.x,y=point.y,left=Math.max(10,Math.min(innerWidth-w-10,x-32)),below=y-h-16<8;
   const top=below?Math.min(innerHeight-h-8,y+18):y-h-16;
   popup.style.left=left+'px';popup.style.top=Math.max(8,top)+'px';
   popup.style.setProperty('--tip-arrow-x',Math.max(14,Math.min(w-14,x-left))+'px');popup.classList.toggle('below',below)
  }
  function show(el,x,y){
   if(!el||!scope.contains(el))return;
   if(frame)cancelAnimationFrame(frame);frame=0;
   active=el;point={x,y};sku.textContent=el.textContent;description.textContent=el.dataset.description||'Omschrijving niet bekend';
   pack.textContent=el.dataset.packaging||'Niet bekend';qty.textContent=el.dataset.quantity||'Niet bekend';
   popup.hidden=false;w=popup.offsetWidth;h=popup.offsetHeight;position()
  }
  function over(e){if(e.pointerType!=='mouse')return;const el=find(e.target);if(el&&el!==active)show(el,e.clientX,e.clientY)}
  function move(e){if(e.pointerType!=='mouse'||!active)return;point={x:e.clientX,y:e.clientY};if(!frame)frame=requestAnimationFrame(()=>{frame=0;position()})}
  function out(e){if(active&&find(e.target)===active&&find(e.relatedTarget)!==active)hide()}
  function focus(e){const el=find(e.target);if(!el)return;const r=el.getBoundingClientRect();show(el,r.left+r.width/2,r.top)}
  function blur(e){if(find(e.target)===active)hide()}
  function key(e){if(e.key==='Escape')hide()}
  const events=[['pointerover',over],['pointermove',move],['pointerout',out],['focusin',focus],['focusout',blur],['pointercancel',hide]];
  for(const [name,fn] of events)scope.addEventListener(name,fn);
  window.addEventListener('scroll',hide,true);window.addEventListener('resize',hide);window.addEventListener('blur',hide);document.addEventListener('keydown',key);
  const observer=new MutationObserver(records=>{if(active&&!active.isConnected){hide();return}if(active&&point&&records.some(record=>record.type==='attributes'&&record.target===active))show(active,point.x,point.y)});observer.observe(scope,{childList:true,subtree:true,attributes:true,attributeFilter:['data-description','data-packaging','data-quantity']});
  return()=>{hide();observer.disconnect();for(const [name,fn] of events)scope.removeEventListener(name,fn);window.removeEventListener('scroll',hide,true);window.removeEventListener('resize',hide);window.removeEventListener('blur',hide);document.removeEventListener('keydown',key)}
 },[]);
 return <><style>{`
 .tracker-article-hover-grid [data-article-tip]{width:fit-content;max-width:100%;cursor:help;border-radius:4px;padding-inline:3px;margin-inline-start:-3px}
 .tracker-article-hover-grid [data-article-tip]:is(:hover,:focus-visible){color:#cba6f7;background:#45475a;outline:none}
 #tracker-article-hover-tip{position:fixed;z-index:10000;pointer-events:none;width:302px;max-width:calc(100vw - 20px);padding:15px 16px 14px;background:#313244;color:#cdd6f4;border-radius:12px;box-shadow:0 12px 30px #11111bb0;box-sizing:border-box;font:14px/1.35 Inter,"Segoe UI",sans-serif;border:1px solid #45475a;transition:none!important;animation:none!important}
 #tracker-article-hover-tip[hidden]{display:none!important}
 #tracker-article-hover-tip::after{content:"";position:absolute;left:var(--tip-arrow-x,30px);top:100%;width:11px;height:11px;transform:translate(-50%,-6px) rotate(45deg);background:#313244;border-bottom:1px solid #45475a;border-right:1px solid #45475a}
 #tracker-article-hover-tip.below::after{top:0;transform:translate(-50%,-6px) rotate(225deg)}
 #tracker-article-hover-tip [data-tip-sku]{font-size:13px;font-weight:700;color:#cba6f7;letter-spacing:.04em}
 #tracker-article-hover-tip [data-tip-desc]{font-size:15px;font-weight:600;margin:5px 0 12px;overflow-wrap:anywhere;white-space:pre-wrap;max-height:160px;overflow:hidden}
 #tracker-article-hover-tip dl{margin:0;display:grid;grid-template-columns:1fr;gap:8px}#tracker-article-hover-tip dl>div{display:flex;justify-content:space-between;align-items:baseline;gap:12px}#tracker-article-hover-tip dt{color:#a6adc8;font-size:12px}#tracker-article-hover-tip dd{text-align:right;margin:0;font-size:13px;font-weight:600;overflow-wrap:anywhere}#tracker-article-hover-tip [data-tip-qty]{color:#a6e3a1}
 `}</style><div className="container-dashboard-grid tracker-article-hover-grid" ref={grid}>{children}</div>
 {createPortal(<div id={ARTICLE_TIP_ID} role="tooltip" ref={tip} hidden><div data-tip-sku/><div data-tip-desc/><dl><div><dt>Verpakking</dt><dd data-tip-pack/></div><div><dt>Aantal in container</dt><dd data-tip-qty/></div></dl></div>,document.body)}</>
}

// Temporary Inkoop-only navigation entry; remove by turning this flag off.
const REP_START_PREVIEW='rep-start-preview';
const REP_DASHBOARD_PREVIEW='rep-dashboard-preview';
const ENABLE_REP_START_PREVIEW=true;

const DOCUMENT_BUCKET='container-documenten';
const DOCUMENT_TYPES=['Bill of Lading','Factuur','Order','Betalingsbewijs','Overig'];
const DOCUMENT_EXTENSIONS=['pdf','doc','docx','xls','xlsx','png','jpg','jpeg','webp'];
function ContainerDocuments({containerId}){
  const [documents,setDocuments]=useState([]);
  const [documentType,setDocumentType]=useState('Bill of Lading');
  const [file,setFile]=useState(null);
  const [busy,setBusy]=useState(false);
  const [refreshing,setRefreshing]=useState(false);
  useBoatLoading(refreshing);
  const [message,setMessage]=useState('');
  const [documentError,setDocumentError]=useState('');
  const [inputKey,setInputKey]=useState(0);
  async function refresh(){
    if(!containerId)return;
    setRefreshing(true);
    const {data,error}=await db.storage.from(DOCUMENT_BUCKET).list(containerId,{limit:1000,sortBy:{column:'created_at',order:'desc'}});
    if(error)setDocumentError('Documenten ophalen mislukt: '+error.message);
    else {setDocuments((data||[]).filter(item=>item.name&&!item.name.startsWith('.')));setDocumentError('')}
    setRefreshing(false);
  }
  useEffect(()=>{setDocuments([]);setFile(null);setMessage('');setDocumentError('');refresh()},[containerId]);
  function info(name){
    const match=name.match(/^([0-4])_([0-9]{13})_([a-z0-9-]+)_(.+)$/i);
    if(!match)return {type:'Overig',name};
    return {type:DOCUMENT_TYPES[Number(match[1])]||'Overig',name:match[4]};
  }
  async function upload(e){
    e.preventDefault();if(!file||busy)return;
    const extension=(file.name.split('.').pop()||'').toLowerCase();
    if(!DOCUMENT_EXTENSIONS.includes(extension)){setDocumentError('Kies een PDF, Word-, Excel- of afbeeldingsbestand.');return}
    if(file.size>10*1024*1024){setDocumentError('Het bestand mag maximaal 10 MB zijn.');return}
    setBusy(true);setDocumentError('');setMessage('');
    try{
      const safeName=file.name.replace(/[^a-zA-Z0-9._-]/g,'_').slice(0,130);
      const randomPart=globalThis.crypto?.randomUUID?.()||Math.random().toString(36).slice(2);
      const path=containerId+'/'+DOCUMENT_TYPES.indexOf(documentType)+'_'+Date.now()+'_'+randomPart+'_'+safeName;
      const {error}=await db.storage.from(DOCUMENT_BUCKET).upload(path,file,{upsert:false,contentType:file.type||'application/octet-stream'});
      if(error)throw error;
      setFile(null);setInputKey(k=>k+1);setMessage('Document succesvol geüpload.');await refresh();
    }catch(err){setDocumentError('Upload mislukt: '+err.message)}finally{setBusy(false)}
  }
  async function openDocument(name,download=false){
    setDocumentError('');
    const path=containerId+'/'+name;
    const {data,error}=await db.storage.from(DOCUMENT_BUCKET).createSignedUrl(path,60,download?{download:info(name).name}:undefined);
    if(error||!data?.signedUrl){setDocumentError('Bestand openen mislukt: '+(error?.message||'Geen link ontvangen'));return}
    const a=document.createElement('a');a.href=data.signedUrl;a.target='_blank';a.rel='noopener noreferrer';
    if(download)a.download=info(name).name;
    document.body.appendChild(a);a.click();a.remove();
  }
  async function removeDocument(name){
    if(busy||!window.confirm('Document "'+info(name).name+'" definitief verwijderen?'))return;
    setBusy(true);setDocumentError('');setMessage('');
    try{
      const {error}=await db.storage.from(DOCUMENT_BUCKET).remove([containerId+'/'+name]);
      if(error)throw error;
      setMessage('Document verwijderd.');await refresh();
    }catch(err){setDocumentError('Verwijderen mislukt: '+err.message)}finally{setBusy(false)}
  }
  return <article className="tracker-documents">
    <h3 style={{marginTop:0}}>📁 Documenten</h3>
    <p style={{fontSize:13,color:'var(--tracker-inline-52697c,#52697c)'}}>Bestanden worden privé bij deze container opgeslagen. Maximaal 10 MB per bestand.</p>
    <form onSubmit={upload} style={{display:'flex',flexWrap:'wrap',gap:12,alignItems:'end',marginBottom:18}}>
      <label style={{flex:'1 1 170px'}}>Documenttype<select value={documentType} onChange={e=>setDocumentType(e.target.value)}>{DOCUMENT_TYPES.map(type=><option key={type} value={type}>{type}</option>)}</select></label>
      <label style={{flex:'2 1 230px'}}>Bestand kiezen<input key={inputKey} type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.webp" required onChange={e=>setFile(e.target.files?.[0]||null)}/></label>
      <button type="submit" disabled={!file||busy}>{busy?'Bezig...':'Bestand uploaden'}</button>
    </form>
    {documentError&&<p className="error" role="alert">{documentError}</p>}
    {message&&<p style={{color:'var(--tracker-success,#176b4d)'}} role="status">{message}</p>}
    <div className="between" style={{marginBottom:8}}><strong>Opgeslagen documenten ({documents.length})</strong><button type="button" className="secondary" disabled={refreshing||busy} onClick={refresh}>{refreshing?'Laden...':'Vernieuwen'}</button></div>
    {!refreshing&&documents.length===0&&<p style={{fontSize:13,color:'var(--tracker-inline-66788a,#66788a)'}}>Nog geen documenten geüpload.</p>}
    {documents.length>0&&<div style={{overflowX:'auto'}}><table style={{width:'100%'}}><thead><tr><th>Type</th><th>Bestandsnaam</th><th>Datum</th><th>Acties</th></tr></thead><tbody>{documents.map(item=><tr key={item.name}><td>{info(item.name).type}</td><td style={{overflowWrap:'anywhere'}}>{info(item.name).name}</td><td>{item.created_at?new Date(item.created_at).toLocaleDateString('nl-NL'):'—'}</td><td><div style={{display:'flex',gap:6,flexWrap:'wrap'}}><button type="button" className="secondary" onClick={()=>openDocument(item.name)}>Bekijken</button><button type="button" className="secondary" onClick={()=>openDocument(item.name,true)}>Downloaden</button><button type="button" className="secondary" disabled={busy} style={{color:'var(--tracker-danger,#b42318)'}} onClick={()=>removeDocument(item.name)}>Verwijderen</button></div></td></tr>)}</tbody></table></div>}
  </article>;
}


function formatTrackerDate(value){
 return value?new Date(value+'T12:00:00').toLocaleDateString('nl-NL'):'—';
}
function formatTrackerTime(value){
 if(!value||!Number.isFinite(Date.parse(value)))return '';
 return new Intl.DateTimeFormat('nl-NL',{dateStyle:'medium',timeStyle:'short'}).format(new Date(value));
}
const etaLookupLabel=type=>({CT:'containernummer',BL:'B/L-nummer',BK:'boekingsnummer'})[type];
const trackingReferenceLabel='B/L- of boekingsnummer';
function EtaCheckStatus({snapshot,lastCheck,unavailable}){
 const result=snapshot?.eta?snapshot:snapshot?.last_eta_result;
 const retrieved=formatTrackerTime(result?.retrieved_at),checked=formatTrackerTime(lastCheck?.attempted_at);
 const label=etaLookupLabel(result?.eta_lookup_type||result?.lookup_type);
 const via=result?' · '+(result.source||'Safecube')+(label?' via '+label:''):'';
 const outcomes={schedule_promoted:'ETA ingevuld via ONE-vaarschema',schedule_saved:'indicatieve scheeps-ETA gevonden',pending:'controle loopt',no_data:'geen nieuwe ETA gevonden',partial_saved:'trackinggegevens gevonden, maar geen nieuwe ETA',request_failed:'controle mislukt',not_saved:'resultaat niet opgeslagen'};
 const checkInfo=checked&&outcomes[lastCheck?.outcome];
 if(!retrieved&&!checkInfo&&!unavailable)return null;
 return <div className="tracker-eta-history" aria-live="polite">
  {retrieved&&<p><strong>ETA opgehaald:</strong> {retrieved}{via} · {formatTrackerDate(result.eta)}</p>}
  {checkInfo&&<p><strong>Laatst gecontroleerd:</strong> {checked} · {checkInfo}</p>}
  {unavailable&&<p>Laatst uitgevoerde controle is niet beschikbaar.</p>}
 </div>;
}

function App(){
 const [session,setSession]=useState(null),[authReady,setAuthReady]=useState(false);
 const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[loginError,setLoginError]=useState(''),[submitting,setSubmitting]=useState(false);
 const [remember,setRemember]=useState(false);
 const [access,setAccess]=useState(null),[retry,setRetry]=useState(0);
 useEffect(()=>{
  if(!db)return;
  let alive=true;
  const {data:{subscription}}=db.auth.onAuthStateChange((_event,next)=>{
   if(alive){setSession(next);setAuthReady(true);if(_event==='SIGNED_OUT')setRemember(false)}
  });
  return()=>{alive=false;subscription.unsubscribe()};
 },[]);
 useEffect(()=>{
  if(!session?.user?.id){setAccess(null);return}
  let valid=true;
  const id=session.user.id;
  db.rpc('get_tracker_role').then(({data,error})=>{
   if(!valid)return;
   setAccess(current=>({id,role:!error&&['inkoop','vertegenwoordiger'].includes(data)?data:null,error:!!error,
    dashboardPreviewEnabled:!error&&data==='inkoop'&&current?.id===id&&current.dashboardPreviewEnabled===true,
    commodityPricesEnabled:!error&&data==='inkoop'&&current?.id===id&&current.commodityPricesEnabled===true}));
   if(!error&&data==='inkoop'){
    // Fetch fresh admin-managed metadata, including for previously remembered sessions.
    db.auth.getUser(session.access_token).then(({data:{user},error})=>{
     if(valid&&!error&&user?.id===id){
      const dashboardPreviewEnabled=user.app_metadata?.tracker_rep_dashboard_preview===true;
      const commodityPricesEnabled=user.app_metadata?.tracker_commodity_prices===true;
      setAccess(current=>current?.id===id&&current.role==='inkoop'?{...current,dashboardPreviewEnabled,commodityPricesEnabled}:current);
     }
    }).catch(()=>{});
   }
  }).catch(()=>{if(valid)setAccess({id,role:null,error:true})});
  return()=>{valid=false}
 },[session?.user?.id,session?.access_token,retry]);
 if(!db)return <main><h1>Container Tracker</h1><p>De tracker is nog niet geconfigureerd.</p></main>;
 if(!authReady)return <main><p role="status">Aanmelding controleren…</p></main>;
 if(!session)return <main className="login tracker-login">
  <span className="tracker-brand-mark"><Ship size={25} aria-hidden="true"/></span>
  <p className="tracker-eyebrow">Logistiek · Inkoop</p><h1>Container Tracker</h1><p>Log in met je goedgekeurde account.</p>
  <form onSubmit={async e=>{
   e.preventDefault();if(submitting)return;setSubmitting(true);setLoginError('');
   loginSession.setRemember(remember);
   try{const{error}=await db.auth.signInWithPassword({email,password});if(error)setLoginError('Inloggen mislukt. Controleer je e-mailadres en wachtwoord.');else setPassword('')}
   catch{setLoginError('Inloggen lukt op dit moment niet. Probeer het opnieuw.')}
   finally{setSubmitting(false)}
  }}>
   <label>E-mailadres<input type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)}/></label>
   <label>Wachtwoord<input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/></label>
   <label className="tracker-login-remember">
    <input type="checkbox" checked={remember} onChange={e=>setRemember(e.target.checked)} aria-labelledby="remember-label" aria-describedby="remember-device" disabled={submitting}/>
    <span id="remember-label">Ingelogd blijven</span>
    <small id="remember-device">Alleen op je eigen toestel.</small>
   </label>
   <button disabled={submitting}>{submitting?'Inloggen…':'Inloggen'}</button>
  </form>
  {loginError&&<p className="error" role="alert">{loginError}</p>}
 </main>;
 if(!access||access.id!==session.user.id)return <main><p role="status">Accountrechten controleren…</p><button className="secondary" onClick={()=>db.auth.signOut()}>Uitloggen</button></main>;
 if(!access.role)return <main className="login tracker-login"><h1>Container Tracker</h1><p role="alert">{access.error?'Accountrechten konden niet worden opgehaald.':'Dit account heeft nog geen toegang. Vraag Inkoop om je account goed te keuren.'}</p>
  {access.error&&<button type="button" onClick={()=>{setAccess(null);setRetry(v=>v+1)}}>Opnieuw proberen</button>} <button type="button" className="secondary" onClick={()=>db.auth.signOut()}>Uitloggen</button></main>;
 return <TrackerApp key={session.user.id+':'+access.role} session={session} rep={access.role==='vertegenwoordiger'} dashboardPreviewEnabled={access.dashboardPreviewEnabled===true} commodityPricesEnabled={access.commodityPricesEnabled===true}/>;
}


function LosCalendar({containers,week,setWeek,identifyCarrier,onDetails,loading,hasLoadError}){
 const today=losToday(),monday=week??losMonday(today);
 const {days,planned,cartons,unknown,unplanned}=useMemo(()=>losWeekData(containers,monday),[containers,monday]);
 const [showUnplanned,setShowUnplanned]=useState(false);
 const containerLabel=n=>n===1?'container':'containers';
 const card=c=>{
  const brand=identifyCarrier(c),n=losCartons(c);
  return <div key={c.id} className="los-cal-card">
   <div className="los-cal-identity"><CarrierCardMark identity={brand}/><div><small title={brand?.name}>{brand?.name||'Rederij onbekend'}</small></div></div><strong className="los-cal-number">{c.container_number}</strong>
   <div className={'los-cal-cartons'+(n===null?' los-cal-unknown':'')}><Box size={14} aria-hidden="true"/>{n===null?'Dozen onbekend':losNumber.format(n)+' dozen'}</div>
   <button type="button" className="los-cal-details" onClick={()=>onDetails(c.id)} aria-label={'Details '+c.container_number}>Details <ArrowUpRight size={14} aria-hidden="true"/></button>
  </div>;
 };
 return <section className="los-calendar" aria-labelledby="los-calendar-title">
  <style>{`
   .los-calendar{min-width:0;color:var(--mocha-text);padding-bottom:24px}
   .los-calendar .los-cal-heading{display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap;margin:0 0 20px}
   .los-calendar .los-cal-heading h1{margin:0;font-size:26px}
   .los-calendar .los-cal-heading p{margin:0 0 5px;color:var(--mocha-subtext0);font-size:12px}
   .los-calendar .los-cal-week-controls{display:flex;align-items:center;gap:9px;flex-wrap:wrap}
   .los-calendar .los-cal-week-controls strong{min-width:150px;text-align:center;font-size:14px}
   :root body .tracker-content .los-calendar button{color:var(--mocha-lavender);background:var(--mocha-surface0);border:0;border-radius:8px;box-shadow:none;padding:9px 11px;margin:0;display:inline-flex;align-items:center;justify-content:center;gap:5px;font-weight:600;line-height:1.2}
   :root body .tracker-content .los-calendar button:hover{background:var(--mocha-surface1);color:var(--mocha-text)}
   .los-calendar .los-cal-summary{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-bottom:20px}
   .los-calendar .los-cal-stat{background:var(--mocha-mantle);padding:16px 18px;border-radius:10px;display:flex;flex-direction:column;gap:6px;align-items:flex-start}
   .los-calendar .los-cal-stat strong{font-size:26px;line-height:1.1;color:var(--mocha-text)}
   .los-calendar .los-cal-stat span{font-size:12px;color:var(--mocha-subtext0)}
   .los-calendar .los-cal-stat small{font-size:11px;color:var(--mocha-subtext0)}
   .los-calendar .los-cal-unknown{color:var(--mocha-yellow)!important}
   .los-calendar .los-cal-board-scroll{overflow-x:auto;padding-bottom:8px}
   .los-calendar .los-cal-board{display:grid;grid-template-columns:repeat(7,minmax(150px,1fr));gap:9px;min-width:1110px;align-items:stretch}
   .los-calendar .los-cal-day{background:var(--mocha-mantle);border-radius:10px;padding:10px;min-width:0;min-height:320px}
   .los-calendar .los-cal-day[data-weekend]{background:var(--mocha-crust)}
   .los-calendar .los-cal-day-head{padding:3px 1px 14px;min-height:91px}
   .los-calendar .los-cal-day-head h2{margin:0 0 4px;font-size:14px;font-weight:700;color:var(--mocha-text)}
   .los-calendar .los-cal-day-head h3{margin:0 0 9px;font-size:17px;font-weight:700;color:var(--mocha-lavender)}
   .los-calendar .los-cal-day[data-today] .los-cal-day-head h3{color:var(--mocha-green)}
   .los-calendar .los-cal-day-head p{margin:3px 0;font-size:11px;color:var(--mocha-subtext0)}
   .los-calendar .los-cal-stack{display:flex;flex-direction:column;gap:8px}
   .los-calendar .los-cal-card{padding:10px;border-radius:8px;background:var(--mocha-surface0);min-width:0;display:flex;flex-direction:column;gap:9px}
   .los-calendar .los-cal-identity{display:flex;align-items:center;gap:7px;min-width:0}
   .los-calendar .los-cal-identity .tracker-card-carrier-mark{width:26px;height:26px;flex:0 0 26px;padding:2px;border-radius:5px}
   .los-calendar .los-cal-identity .tracker-card-carrier-mark img{max-width:100%;max-height:100%;object-fit:contain}
   .los-calendar .los-cal-identity div{min-width:0;flex:1}
   .los-calendar .los-cal-identity strong,.los-calendar .los-cal-identity small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
   .los-calendar .los-cal-number{font-size:13px;font-weight:700;line-height:1.3;letter-spacing:0;overflow-wrap:anywhere}
   .los-calendar .los-cal-identity small{font-size:10px;color:var(--mocha-subtext0);margin-top:3px}
   .los-calendar .los-cal-cartons{display:flex;align-items:center;gap:5px;font-size:12px;color:var(--mocha-green)}
   :root body .tracker-content .los-calendar button.los-cal-details{background:transparent;padding:4px 0;font-size:11px;justify-content:flex-start}
   :root body .tracker-content .los-calendar button.los-cal-details:hover{color:var(--mocha-mauve)}
   .los-calendar .los-cal-empty{color:var(--mocha-subtext0);font-size:11px;margin:6px 0}
   .los-calendar .los-cal-notice{margin:12px 0;color:var(--mocha-subtext0);font-size:12px}
   .los-calendar .los-cal-unplanned{margin-top:15px;background:var(--mocha-mantle);padding:16px;border-radius:10px}
   .los-calendar .los-cal-unplanned h2{font-size:16px;margin:0 0 12px}
   .los-calendar .los-cal-unplanned-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:10px}
  `}</style>
  <div className="los-cal-heading"><div><p>Werkruimte / Testpagina</p><h1 id="los-calendar-title">Loskalender <span className="quiet-dashboard-badge">Testpagina</span></h1></div>
   <div className="los-cal-week-controls"><button type="button" onClick={()=>setWeek(monday-7*86400000)} aria-label="Vorige week"><ChevronLeft size={17}/></button><strong aria-live="polite">{losDateFormat.format(monday)} – {losDateFormat.format(monday+6*86400000)} {new Date(monday+6*86400000).getUTCFullYear()}</strong><button type="button" onClick={()=>setWeek(monday+7*86400000)} aria-label="Volgende week"><ChevronRight size={17}/></button><button type="button" onClick={()=>setWeek(null)}>Vandaag</button></div>
  </div>
  {loading&&containers.length===0?<p role="status">Planning laden…</p>:<>
   {hasLoadError&&<p className="los-cal-notice" role="status">De planning kon niet volledig worden vernieuwd. Zichtbare gegevens kunnen verouderd zijn.</p>}
   <div className="los-cal-summary">
    <div className="los-cal-stat"><span>Geplande containers deze week</span><strong>{planned.length}</strong><small>Op basis van geplande losdatum</small></div>
    <div className="los-cal-stat"><span>Bekend aantal dozen deze week</span><strong>{losNumber.format(cartons)}</strong><small className={unknown?'los-cal-unknown':undefined}>{unknown?unknown+' '+containerLabel(unknown)+' met onbekend aantal':'Alle aantallen bekend'}</small></div>
    <div className="los-cal-stat"><span>Nog te plannen (alle actieve)</span><strong>{unplanned.length}</strong><button type="button" aria-expanded={showUnplanned} onClick={()=>setShowUnplanned(v=>!v)}>{showUnplanned?'Verbergen':'Bekijken'}</button></div>
   </div>
   <div className="los-cal-board-scroll"><div className="los-cal-board">
    {days.map((d,i)=><div key={d.key} className="los-cal-day" data-weekend={i>=5||undefined} data-today={d.day===today||undefined}>
     <div className="los-cal-day-head"><h2>{losWeekdays[i]}</h2><h3>{losDateFormat.format(d.day)}</h3><p>{d.rows.length} {containerLabel(d.rows.length)}</p><p>{losNumber.format(d.cartons)} dozen{d.unknown>0&&<span className="los-cal-unknown"> + {d.unknown} onbekend</span>}</p></div>
     <div className="los-cal-stack">{d.rows.length?d.rows.map(card):<p className="los-cal-empty">Geen lossingen</p>}</div>
    </div>)}
   </div></div>
   <p className="los-cal-notice">Geplande losdatum is leidend; ETA alleen is geen losafspraak.</p>
   {showUnplanned&&<div className="los-cal-unplanned"><h2>Nog te plannen</h2>{unplanned.length?<div className="los-cal-unplanned-grid">{unplanned.map(card)}</div>:<p>Alle actieve containers zijn ingepland.</p>}</div>}
  </>}
 </section>;
}


const STATS_2027='statistics-2027';
function etaDateDiff(first,current){
 const valid=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
 return valid(first)&&valid(current)?Math.round((Date.parse(current+'T00:00:00Z')-Date.parse(first+'T00:00:00Z'))/86400000):null;
}
function EtaBaselineHover({container,baseline,check,children}){
 const anchor=useRef(null),tip=useRef(null);
 const [position,setPosition]=useState(null);
 const delta=etaDateDiff(baseline?.first_eta,container.eta);
 const diff=delta===null?'Niet beschikbaar':delta===0?'Geen verschil':Math.abs(delta)+(Math.abs(delta)===1?' dag':' dagen')+(delta>0?' later':' eerder');
 const format=d=>d?formatTrackerDate(d):'Niet bekend';
 const verified=check?.eta===container.eta&&Boolean(check?.attempted_at);
 const title=baseline?.is_startmeting?'ETA sinds startmeting':'ETA sinds eerste meting';
 const show=()=>{const r=anchor.current?.getBoundingClientRect();if(r)setPosition({x:r.left+r.width/2,y:r.top,bottom:r.bottom})};
 const hide=()=>setPosition(null);
 useEffect(()=>{if(!position)return;const close=e=>{if(e.type!=='keydown'||e.key==='Escape')hide()};window.addEventListener('keydown',close);window.addEventListener('scroll',close,true);window.addEventListener('resize',close);window.addEventListener('blur',close);return()=>{window.removeEventListener('keydown',close);window.removeEventListener('scroll',close,true);window.removeEventListener('resize',close);window.removeEventListener('blur',close)}},[position]);
 const safeLeft=position?Math.max(10,Math.min(window.innerWidth-320,position.x-155)):0;
 return <><strong ref={anchor} tabIndex={0} style={{cursor:'help',outlineOffset:3}} aria-label={format(container.eta)+'. '+(baseline?.is_startmeting?'Startmeting: ':'Eerste ETA: ')+format(baseline?.first_eta)+'. '+diff} onPointerEnter={show} onPointerLeave={hide} onFocus={show} onBlur={hide}>{children}</strong>
 {position&&createPortal(<div ref={tip} role="tooltip" style={{position:'fixed',zIndex:10001,pointerEvents:'none',left:safeLeft,top:position.y>275?position.y-10:position.bottom+10,transform:position.y>275?'translateY(-100%)':undefined,width:310,maxWidth:'calc(100vw - 20px)',padding:'14px 16px',background:'#313244',color:'#cdd6f4',borderRadius:10,boxShadow:'0 9px 28px #11111bb0',font:'13px/1.35 Inter,Segoe UI,sans-serif'}}>
 <h3 style={{color:'#cba6f7',fontSize:14,margin:'0 0 12px'}}>{title}</h3>
 <dl style={{display:'grid',gap:8,margin:0}}>{[[baseline?.is_startmeting?'Start-ETA':'Eerste ETA',format(baseline?.first_eta)],['Huidige ETA',format(container.eta)],['Verschil',diff],['Vastgelegd op',formatTrackerTime(baseline?.first_checked_at)||'—'],['Bron eerste meting',baseline?.first_source||'—'],['Laatste bevestiging',verified?formatTrackerTime(check.attempted_at):'Niet bevestigd']].map(([label,value])=><div key={label} style={{display:'flex',justifyContent:'space-between',gap:10}}><dt style={{color:'#a6adc8'}}>{label}</dt><dd style={{margin:0,textAlign:'right',fontWeight:600,color:label==='Verschil'?(delta>0?'#f38ba8':delta<0?'#a6e3a1':'#cdd6f4'):'#cdd6f4'}}>{value}</dd></div>)}</dl>
 {baseline?.is_startmeting&&<p style={{fontSize:11,color:'#a6adc8',margin:'10px 0 0'}}>Oorspronkelijke historie ontbreekt; vergelijking vanaf vastgelegde startmeting.</p>}
 {!baseline&&<p style={{fontSize:11,color:'#a6adc8',margin:'10px 0 0'}}>Nog geen automatische ETA vastgelegd.</p>}
 {(baseline?.first_source==='ONE-vaarschema'||check?.kind==='one_schedule')&&<p style={{fontSize:11,color:'#a6adc8',margin:'8px 0 0'}}>ONE-vaarschema is een scheeps-ETA, geen bevestiging op containerniveau.</p>}
 </div>,document.body)}</>;
}
const statsMonths=['Jan','Feb','Mrt','Apr','Mei','Jun','Jul','Aug','Sep','Okt','Nov','Dec'];
const statsMonthNames=['januari','februari','maart','april','mei','juni','juli','augustus','september','oktober','november','december'];
function statsSummary(rows){
 return rows.reduce((a,r)=>{const n=losCartons(r);a.count++;if(n===null)a.unknown++;else{a.known++;a.boxes+=n}return a},{count:0,boxes:0,known:0,unknown:0});
}
function statsGroups(rows,key,identifyCarrier){
 const map=new Map();
 for(const r of rows){
  const names=key==='carrier'?[identifyCarrier(r)?.name||'Rederij onbekend']:r.suppliers?.length?[...new Set(r.suppliers.map(x=>String(x).trim()).filter(Boolean))]:['Leverancier onbekend'];
  for(const name of names){if(!map.has(name))map.set(name,[]);map.get(name).push(r)}
 }
 return [...map.entries()].map(([name,group])=>({name,...statsSummary(group)})).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name,'nl'));
}
function StatsChart({monthly,kind,available,selected,onMonth}){
 const w=610,h=208,left=35,right=7,top=21,bottom=29,usable=w-left-right,base=h-bottom,range=base-top,col=usable/12;
 const vals=monthly.map(x=>kind==='count'?x.count:x.boxes);
 const step=kind==='count'?4:4000,max=Math.ceil(Math.max(1,...vals)/step)*step;
 return <svg viewBox={`0 0 ${w} ${h}`} role="group" aria-label={kind==='count'?'Containers per maand':'Dozen per maand'}>
 {Array.from({length:5},(_,i)=>{const value=max*i/4,y=base-range*i/4;return <g key={i}><line x1={left} x2={w-right} y1={y} y2={y} stroke="#313244"/><text x={left-7} y={y+4} className="stats-axis" textAnchor="end">{kind==='count'?losNumber.format(value):losNumber.format(Math.round(value/1000))+'k'}</text></g>})}
 {vals.map((v,i)=>{const x=left+col*i+(col-24)/2,bh=v/max*range,future=i>=available,sel=selected===i;const label=future?'—':losNumber.format(v);
 return <g key={i} role={future?undefined:'button'} tabIndex={future?undefined:0} aria-pressed={future?undefined:sel} aria-label={future?undefined:statsMonthNames[i]+': '+label} style={{cursor:future?'default':'pointer'}} onClick={()=>!future&&onMonth(i)} onKeyDown={e=>{if(!future&&(e.key==='Enter'||e.key===' ')){e.preventDefault();onMonth(i)}}}>
 <title>{future?'Toekomstige maand':statsMonthNames[i]+': '+label+(kind==='count'?' containers':' bekende dozen'+(monthly[i].unknown?' ('+monthly[i].unknown+' onbekend)':''))}</title>
 <rect x={x} y={future?base-2:base-bh} width={24} height={future?2:bh} rx={4} fill={future?'#45475a':kind==='count'?'#b4befe':'#a6e3a1'} opacity={selected!==null&&!sel&&!future ? 0.45 : 1}/>
 <text x={x+12} y={future?base-9:base-bh-7} className={future?'stats-future':'stats-num'} textAnchor="middle">{label}</text><text x={x+12} y={h-7} className="stats-axis" style={sel?{fill:'#cba6f7',fontWeight:700}:undefined} textAnchor="middle">{statsMonths[i]}</text>
 </g>})}</svg>;
}
function Stats2027({db,identifyCarrier}){
 const [rows,setRows]=useState(null),[error,setError]=useState(''),[last,setLast]=useState(null),[month,setMonth]=useState(null),[monitor,setMonitor]=useState(false);
 const section=useRef(null),busy=useRef(false);
 useEffect(()=>{let active=true;async function refresh(){if(busy.current||document.visibilityState==='hidden')return;busy.current=true;try{const r=await db.rpc('get_tracker_receipts_2027');if(r.error||!Array.isArray(r.data))throw new Error('Statistieken niet beschikbaar');if(active){setRows(r.data);setLast(new Date());setError('')}}catch{if(active)setError('Statistieken konden niet worden vernieuwd.')}finally{busy.current=false}}refresh();const id=setInterval(refresh,300000);const visible=()=>{if(document.visibilityState==='visible')refresh()};document.addEventListener('visibilitychange',visible);return()=>{active=false;clearInterval(id);document.removeEventListener('visibilitychange',visible)}},[db]);
 useEffect(()=>{const change=()=>{if(!document.fullscreenElement)setMonitor(false)};const esc=e=>{if(e.key==='Escape')setMonitor(false)};document.addEventListener('fullscreenchange',change);document.addEventListener('keydown',esc);return()=>{document.removeEventListener('fullscreenchange',change);document.removeEventListener('keydown',esc);if(document.fullscreenElement===section.current)document.exitFullscreen().catch(()=>{})}},[]);
 const today=new Date(losToday()),year=today.getUTCFullYear(),available=year<2027?0:year>2027?12:today.getUTCMonth()+1;
 const all=useMemo(()=>[...new Map((rows||[]).filter(r=>typeof r.received_date==='string'&&r.received_date.startsWith('2027-')).map(r=>[r.id,r])).values()],[rows]);
 const monthOf=r=>Number(r.received_date.slice(5,7))-1;
 const monthly=Array.from({length:12},(_,i)=>statsSummary(all.filter(r=>monthOf(r)===i)));
 const chosen=month===null?all:all.filter(r=>monthOf(r)===month),summary=statsSummary(chosen);
 const label=month===null?'2027 tot nu':statsMonthNames[month]+' 2027';
 const rangeLabel=month!==null?label:year<2027?'Vanaf 1 januari 2027':year>2027?'1 januari t/m 31 december 2027':'1 januari t/m '+today.getUTCDate()+' '+statsMonthNames[today.getUTCMonth()]+' 2027';
 const toggle=async()=>{if(monitor){setMonitor(false);if(document.fullscreenElement===section.current)await document.exitFullscreen().catch(()=>{});}else{setMonitor(true);setMonth(null);try{await section.current?.requestFullscreen()}catch{}}};
 const ranks=key=>{const groups=statsGroups(chosen,key,identifyCarrier);return groups.length?<div className="stats-list">{groups.map(g=><div className="stats-rank" key={g.name}><span title={g.name}>{g.name}</span><div className="stats-track"><i style={{width:100*g.count/groups[0].count+'%',background:key==='carrier'?'#b4befe':'#cba6f7'}}/></div><b>{losNumber.format(g.count)}{key==='carrier'&&<small>{losNumber.format(g.boxes)} dozen{g.unknown?' · '+g.unknown+' onbekend':''}</small>}</b></div>)}</div>:<p className="stats-muted">Nog geen ontvangen containers.</p>};
 return <section ref={section} className={'tracker-stats'+(monitor?' stats-monitor':'')} aria-labelledby="stats-title"><style>{`
 .tracker-stats{color:var(--mocha-text);min-width:0;padding:0 0 20px; font-variant-numeric:tabular-nums}
 .tracker-stats.stats-monitor{position:fixed;inset:0;z-index:5000;background:#1e1e2e;overflow:auto;padding:24px 36px}
 body:has(.tracker-stats.stats-monitor) .tracker-boat-overlay{display:none!important}
 .tracker-stats h1{font-size:29px;letter-spacing:-.04em;margin:0;font-weight:650}.tracker-stats h2{margin:0;font-size:16px;font-weight:650}
 .tracker-stats .stats-head{display:flex;justify-content:space-between;align-items:flex-end;gap:14px;flex-wrap:wrap;margin-bottom:20px}
 .tracker-stats .stats-muted{font-size:12px;color:#a6adc8;margin:5px 0 0}.tracker-stats .stats-actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
 :root body .tracker-stats .stats-actions button{background:transparent;color:#b4befe;display:inline-flex;align-items:center;gap:6px;border:0;padding:8px 10px;margin:0}
 :root body .tracker-stats .stats-actions button:hover{background:#313244}.tracker-stats .stats-actions label{display:flex;flex-direction:row;align-items:center;gap:7px;color:#a6adc8;font-size:12px}
 .tracker-stats .stats-hero{display:grid;grid-template-columns:1fr 1fr .8fr;gap:14px;margin-bottom:16px}
 .tracker-stats .stats-panel,.tracker-stats .stats-metric{background:#181825;border:0;border-radius:12px;padding:18px 20px;min-width:0}
 .tracker-stats .stats-metric{padding:20px 24px}.tracker-stats .stats-metric>span{display:flex;align-items:center;gap:8px;font-size:13px;color:#a6adc8}.tracker-stats .stats-metric svg{color:#b4befe}
 .tracker-stats .stats-metric strong{display:block;font-size:clamp(34px,4.2vw,64px);letter-spacing:-.045em;line-height:1.13;margin:10px 0 3px}
 .tracker-stats .stats-metric:first-child strong{color:#b4befe}.tracker-stats .stats-metric:nth-child(2) strong{color:#a6e3a1}.tracker-stats .stats-metric small{display:block;font-size:12px;color:#a6adc8}.tracker-stats .stats-metric .stats-warning{color:#f9e2af;margin-top:5px}
 .tracker-stats .stats-grid{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:16px}.tracker-stats .stats-chart{height:208px;margin-top:8px}.tracker-stats .stats-chart svg{width:100%;height:100%;overflow:visible}
 .tracker-stats .stats-axis{fill:#a6adc8;font-size:11px}.tracker-stats .stats-num{fill:#cdd6f4;font-size:11px;font-weight:600}.tracker-stats .stats-future{fill:#6c7086;font-size:10px}.tracker-stats g[role=button]:hover rect{filter:brightness(1.15)}
 .tracker-stats .stats-list{display:grid;gap:12px;margin-top:16px}.tracker-stats .stats-rank{display:grid;grid-template-columns:minmax(90px,1.3fr) minmax(70px,1.2fr) 100px;align-items:center;gap:12px;font-size:13px}.tracker-stats .stats-rank>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.tracker-stats .stats-rank>b{text-align:right;font-size:13px}.tracker-stats .stats-rank small{display:block;color:#a6adc8;font-size:10px;font-weight:400}.tracker-stats .stats-track{background:#313244;height:8px;border-radius:5px;overflow:hidden}.tracker-stats .stats-track i{height:100%;display:block;border-radius:5px}
 .tracker-stats .stats-foot{display:flex;justify-content:space-between;gap:12px;margin-top:10px;font-size:11px;color:#a6adc8;flex-wrap:wrap}
 .tracker-stats.stats-monitor .stats-metric strong{font-size:clamp(45px,5.2vw,86px)}.tracker-stats.stats-monitor .stats-chart{height:clamp(190px,29vh,300px)}
 @media(max-width:1000px){.tracker-stats .stats-grid{grid-template-columns:1fr}.tracker-stats .stats-hero{grid-template-columns:1fr 1fr}.tracker-stats .stats-metric:last-child{grid-column:span 2}}
 `}</style>
 <div className="stats-head"><div><p className="stats-muted">Werkruimte / Statistieken</p><h1 id="stats-title">Statistieken 2027</h1><p className="stats-muted">Werkelijk geloste containers vanaf 1 januari 2027</p></div><div className="stats-actions"><label>Periode <select value={month===null?'all':month} onChange={e=>setMonth(e.target.value==='all'?null:Number(e.target.value))}><option value="all">2027 tot nu</option>{statsMonthNames.slice(0,available).map((name,i)=><option value={i} key={i}>{name}</option>)}</select></label><button type="button" onClick={toggle}><ExternalLink size={16}/>{monitor?'Normale weergave':'Schermmodus'}</button></div></div>
 {error&&<p role="alert" style={{color:'#f9e2af'}}>{error}{rows?' Laatst ontvangen gegevens worden getoond.':''}</p>}
 {rows===null?<p role="status">{error?'Geen statistieken beschikbaar.':'Statistieken laden…'}</p>:<>
 <div className="stats-hero"><div className="stats-metric"><span><Box size={18}/> Containers ontvangen</span><strong>{losNumber.format(summary.count)}</strong><small>{rangeLabel}</small></div><div className="stats-metric"><span><Box size={18}/> Totaal ontvangen dozen</span><strong>{losNumber.format(summary.boxes)}</strong><small>Som van ingevulde aantallen</small><small className={summary.unknown?'stats-warning':undefined}>{summary.unknown?'Bij '+summary.unknown+' container'+(summary.unknown===1?'':'s')+' ontbreekt het aantal dozen.':summary.count?'Alle aantallen bekend':'Nog geen ontvangen containers'}</small></div><div className="stats-metric"><span><Info size={18}/> Dozen per container</span><strong>{summary.known?losNumber.format(Math.round(summary.boxes/summary.known)):'—'}</strong><small>Gemiddelde van bekende aantallen</small></div></div>
 <div className="stats-grid"><div className="stats-panel"><h2>Containers per maand</h2><p className="stats-muted">Werkelijk gelost · kalenderjaar 2027</p><div className="stats-chart"><StatsChart monthly={monthly} kind="count" available={available} selected={month} onMonth={i=>setMonth(month===i?null:i)}/></div><p className="stats-muted">Klik op een maand om te filteren.</p></div><div className="stats-panel"><h2>Dozen per maand</h2><p className="stats-muted">Bekende aantallen · kalenderjaar 2027</p><div className="stats-chart"><StatsChart monthly={monthly} kind="boxes" available={available} selected={month} onMonth={i=>setMonth(month===i?null:i)}/></div><p className="stats-muted">Onbekende aantallen tellen niet mee bij het dozentotaal.</p></div></div>
 <div className="stats-grid"><div className="stats-panel"><h2>Verdeling per rederij</h2><p className="stats-muted">Containers en bekende dozen · {label}</p>{ranks('carrier')}</div><div className="stats-panel"><h2>Verdeling per leverancier</h2><p className="stats-muted">Containers met deze leverancier · {label}</p>{ranks('suppliers')}<p className="stats-muted">Een container kan meerdere leveranciers bevatten. Dozen per leverancier zijn niet bekend.</p></div></div>
 <div className="stats-foot"><span>Bijgewerkt: {last?last.toLocaleString('nl-NL',{timeZone:'Europe/Amsterdam'}):'—'} · automatisch elke 5 minuten</span><span>Ontvangst = werkelijk gelost bij ZNP, niet de ETA of geplande losdatum.</span></div>
 </>}
 </section>;
}

function TrackerApp({session,rep,dashboardPreviewEnabled,commodityPricesEnabled}){
const [unloadingTarget,setUnloadingTarget]=useState(()=>readUnloadingLink(window.location.hash));
const [loadedOnce,setLoadedOnce]=useState(false);
const scrolledUnloadingTarget=useRef(null);
const signOut=()=>{try{writeAisCache(window.localStorage,aisCacheKey(session.user.id),{});}catch{}return db.auth.signOut();};const desktop=useDesktopLayout();const[sealines,setSealines]=useState([]),[sealinesLoaded,setSealinesLoaded]=useState(false),[newCarrier,setNewCarrier]=useState(''),[etaRetryBusy,setEtaRetryBusy]=useState(false),[etaRetryNotice,setEtaRetryNotice]=useState(null),[etaChecks,setEtaChecks]=useState({}),[creatingContainer,setCreatingContainer]=useState(false),[containerNotice,setContainerNotice]=useState(''),[data,setData]=useState([]),[selected,setSelected]=useState(unloadingTarget),[view,setView]=useState(()=>unloadingTarget?'detail':rep?'search':location.hash==='#wereldkaart'?'world-map':location.hash==='#loas'?'loas':'dashboard'),[sidebarCollapsed,setSidebarCollapsed]=useState(true),[error,setError]=useState(''),[loading,setLoading]=useState(false),[deletingSupplier,setDeletingSupplier]=useState(null),[editingArticle,setEditingArticle]=useState(null),[articleEdit,setArticleEdit]=useState(null),[savingArticle,setSavingArticle]=useState(false),[deletingArticle,setDeletingArticle]=useState(null),[archivingId,setArchivingId]=useState(null),[dashboardQuery,setDashboardQuery]=useState(''),[draft,setDraft]=useState(emptyContainerDraft),[supplier,setSupplier]=useState(''),[supplierQuery,setSupplierQuery]=useState(''),[supplierOptions,setSupplierOptions]=useState([]),[line,setLine]=useState({container_supplier_id:'',article_number:'',order_number:'',description:'',quantity:''}),[addingForSupplier,setAddingForSupplier]=useState(null),[addingArticle,setAddingArticle]=useState(false);
const [articleResetVersion,setArticleResetVersion]=useState(0);
const [confirmedEta,setConfirmedEta]=useState({});
const [etaBaselines,setEtaBaselines]=useState({});
const [repQuery,setRepQuery]=useState(''),[origin,setOrigin]=useState(unloadingTarget&&rep?'search':'containers');
const previewEnabled=ENABLE_REP_START_PREVIEW&&!rep;
// The existing server-managed preview permission is assigned to Mike only.
const blPreviewEnabled=!rep&&desktop&&dashboardPreviewEnabled===true;
const canTestV2=!desktop&&!rep&&dashboardPreviewEnabled===true;
const testV2=canTestV2&&view==='testv2';
const canLosCalendar=desktop&&!rep&&dashboardPreviewEnabled===true;
const canStats=desktop&&!rep&&dashboardPreviewEnabled===true;
useEffect(()=>{if(view===STATS_2027&&!canStats)setView(rep?'search':'dashboard')},[view,canStats,rep]);
const [losCalendarWeek,setLosCalendarWeek]=useState(null);
useEffect(()=>{if(view===LOS_CALENDAR&&!canLosCalendar)setView(rep?'search':'dashboard')},[view,canLosCalendar,rep]);
const canQuietDashboard=desktop&&!rep&&dashboardPreviewEnabled===true;
const quietDashboard=canQuietDashboard&&view===QUIET_DASHBOARD;
 const canUseArticleHover=desktop&&!rep;
 const canArticleHoverDashboard=canUseArticleHover&&dashboardPreviewEnabled===true;
 const articleHoverTest=canArticleHoverDashboard&&view===ARTICLE_HOVER_DASHBOARD;
 const articleHoverDashboard=articleHoverTest||(canUseArticleHover&&view==='dashboard');
 const [articleHoverQuery,setArticleHoverQuery]=useState('');
 const [articleHoverCatalog,setArticleHoverCatalog]=useState({key:'',items:new Map()});
 const articleHoverCatalogKey=useMemo(()=>{
  if(!canUseArticleHover)return '';
  return JSON.stringify([...new Set(data.filter(c=>!c.archived).flatMap(c=>(c.container_suppliers||[]).flatMap(s=>(s.article_lines||[]).map(i=>String(i.article_number??'').trim().toUpperCase()).filter(Boolean))))].sort());
 },[canUseArticleHover,data]);
 useEffect(()=>{
  if(!canUseArticleHover||!articleHoverCatalogKey)return;
  let cancelled=false;
  async function preload(){
   const codes=JSON.parse(articleHoverCatalogKey),items=new Map();
   try{
    // Load only active SKUs, once per changed list, outside hover events.
    for(let start=0;start<codes.length;start+=80){
     const result=await db.from('article_catalog').select('article_code,description,packaging').in('article_code',codes.slice(start,start+80));
     if(cancelled)return;
     if(result.error)throw result.error;
     for(const row of result.data||[])items.set(row.article_code,row);
    }
   }catch{/* Existing article line and honest unknown packaging remain usable. */}
   if(!cancelled)setArticleHoverCatalog({key:articleHoverCatalogKey,items});
  }
  void preload();
  return()=>{cancelled=true};
 },[canUseArticleHover,articleHoverCatalogKey]);
 function getHoverArticleData(line){
  const found=articleHoverCatalog.items.get(String(line.article_number??'').trim().toUpperCase());
  return {
   tabIndex:0,"data-article-tip":"true",
   "data-description":String(found?.description||line.description||'').trim(),
   "data-packaging":articleHoverCatalog.key!==articleHoverCatalogKey&&!found?'Wordt opgehaald…':String(found?.packaging||'').trim(),
   "data-quantity":articleTipQuantity(line.quantity),"aria-describedby":ARTICLE_TIP_ID
  };
 }
 useEffect(()=>{if(view===ARTICLE_HOVER_DASHBOARD&&!canArticleHoverDashboard)setView(rep?'search':'dashboard')},[view,canArticleHoverDashboard,rep]);
const [quietDashboardQuery,setQuietDashboardQuery]=useState('');
useEffect(()=>{if(view===QUIET_DASHBOARD&&!canQuietDashboard)setView(rep?'search':'dashboard')},[view,canQuietDashboard,rep]);
const [testQuery,setTestQuery]=useState('');
useEffect(()=>{if(view==='testv2'&&!canTestV2)setView('dashboard')},[view,canTestV2]);
const previewRoute=view==='detail'?origin:view;
const isRepSearchPreview=previewEnabled&&previewRoute===REP_START_PREVIEW;
const isRepDashboardPreview=dashboardPreviewEnabled&&previewRoute===REP_DASHBOARD_PREVIEW;
const isRepPreview=isRepSearchPreview||isRepDashboardPreview;
const repDashboard=rep||isRepDashboardPreview;
const [repDashboardQuery,setRepDashboardQuery]=useState('');
const visibleDashboardQuery=articleHoverTest?articleHoverQuery:quietDashboard?quietDashboardQuery:testV2?testQuery:isRepDashboardPreview?repDashboardQuery:dashboardQuery;
const setVisibleDashboardQuery=articleHoverTest?setArticleHoverQuery:quietDashboard?setQuietDashboardQuery:testV2?setTestQuery:isRepDashboardPreview?setRepDashboardQuery:setDashboardQuery;
const creationLocked=useRef(false);
const loadEpoch=useRef(0),foregroundLoads=useRef(0);
const [deletingContainer,setDeletingContainer]=useState(null),[deleteNotice,setDeleteNotice]=useState('');
const drawer=useRef(null);
const [mapMobileToolbar,setMapMobileToolbar]=useState(null);
const [mapFocus,setMapFocus]=useState(null);
const focusSequence=useRef(0);
function openShipOnMap(container){
 setMapFocus({id:container.id,token:++focusSequence.current});
 setView('world-map');window.scrollTo(0,0);
}
function clearUnloadingLink(){
 if(readUnloadingLink(window.location.hash))history.replaceState(history.state,'',location.pathname+location.search);
 setUnloadingTarget(null);
 scrolledUnloadingTarget.current=null;
}
useEffect(()=>{
 const openLinked=()=>{
  const id=readUnloadingLink(window.location.hash);
  if(!id)return;
  scrolledUnloadingTarget.current=null;
  setUnloadingTarget(id);setSelected(id);setOrigin(rep?'search':'containers');setView('detail');
 };
 window.addEventListener('hashchange',openLinked);
 return()=>window.removeEventListener('hashchange',openLinked);
},[rep]);
function changeView(next){
 if(next==='testv2'&&!canTestV2)return;
 if(next===LOS_CALENDAR&&!canLosCalendar)return;
 if(next===STATS_2027&&!canStats)return;
 if(next===QUIET_DASHBOARD&&!canQuietDashboard)return;
 if(next===ARTICLE_HOVER_DASHBOARD&&!canArticleHoverDashboard)return;
 if(rep&&!['search','dashboard','world-map'].includes(next))return;
 if(next===REP_START_PREVIEW&&!previewEnabled)return;
 if(next===REP_DASHBOARD_PREVIEW&&!dashboardPreviewEnabled)return;
 if(next===BL_PREVIEW&&!blPreviewEnabled)return;
 if(['commodity-prices','paper-prices','freight-prices'].includes(next)&&(!commodityPricesEnabled||rep))return;
 drawer.current?.close();
 clearUnloadingLink();
 setMapFocus(null);
 if(next==='detail')setOrigin(rep?'search':'containers');
 setView(next);window.scrollTo(0,0);
}
useEffect(()=>{if(view===BL_PREVIEW&&!blPreviewEnabled)setView(rep?'search':'dashboard')},[view,blPreviewEnabled,rep]);
function openDetails(id){
 if(repDashboard&&!data.some(c=>c.id===id&&!c.archived))return;
 clearUnloadingLink();
 setSelected(id);setOrigin(view);setView('detail');window.scrollTo(0,0);
}
async function saveNote(articleId,instructions){
 const result=await db.rpc('save_unloading_instructions',{article_line_id:articleId,instructions});
 if(result.error)throw result.error;
 loadEpoch.current++;
 setData(data=>data.map(c=>({...c,container_suppliers:c.container_suppliers.map(s=>({...s,article_lines:s.article_lines.map(a=>a.id===articleId?{...a,unloading_instructions:instructions}:a)}))})));
}
useEffect(()=>{
 const onHash=()=>setView(v=>location.hash==='#wereldkaart'?'world-map':!rep&&location.hash==='#loas'?'loas':['world-map','loas'].includes(v)?(rep?'search':'dashboard'):v);
 addEventListener('hashchange',onHash);
 return()=>removeEventListener('hashchange',onHash);
},[rep]);
useEffect(()=>{
 const hash=view==='world-map'?'#wereldkaart':!rep&&view==='loas'?'#loas':'';
 if(hash&&location.hash!==hash)history.replaceState(null,'',hash);
 else if(!hash&&['#wereldkaart','#loas'].includes(location.hash))history.replaceState(null,'',location.pathname+location.search);
},[view,rep]);
useEffect(()=>{if(!session||rep){setSealines([]);setSealinesLoaded(false);return;}let cancelled=false;db.functions.invoke('safecube-eta',{body:{action:'sealines'}}).then(({data,error})=>{if(!cancelled&&!error&&Array.isArray(data?.sealines)){setSealines(data.sealines);setSealinesLoaded(true)}}).catch(()=>{});return()=>{cancelled=true}},[session?.user?.id,rep]);
async function load({quiet=false,isCurrent=()=>true}={}){
 const epoch=++loadEpoch.current;
 const relevant=()=>epoch===loadEpoch.current&&(!quiet||(isCurrent()&&document.visibilityState==='visible'));
 if(!quiet){foregroundLoads.current++;setLoading(true)}
 try{
  const result=[];
  let after=null;
  const size=150;
  if(rep){
   for(;;){
    const {data,error}=await db.rpc('get_representative_containers',{after_id:after,page_size:size});
    if(!relevant())return;
    if(error||!Array.isArray(data))throw error||new Error('Containers zijn niet beschikbaar.');
    result.push(...data);
    if(data.length<size)break;
    const cursor=data.at(-1)?.id;
    if(!cursor||cursor===after)throw new Error('Containers konden niet volledig worden geladen.');
    after=cursor;
   }
  }else{
   for(let start=0;;start+=size){
    const {data,error}=await db.from('containers').select('*,container_suppliers(*,article_lines(*,article_unloading_instructions(instructions)))')
     .order('eta',{ascending:true,nullsFirst:false}).order('id').range(start,start+size-1);
    if(!relevant())return;
    if(error||!Array.isArray(data))throw error||new Error('Containers zijn niet beschikbaar.');
    result.push(...data.map(c=>({...c,container_suppliers:c.container_suppliers.map(s=>({...s,article_lines:s.article_lines.map(a=>({...a,unloading_instructions:a.article_unloading_instructions?.instructions||''}))}))})));
    if(data.length<size)break;
   }
  }
  if(!relevant())return;
  const [verified,shipChecks,baselines]=await Promise.all([db.rpc('get_confirmed_eta_checks'),db.rpc('get_one_schedule_eta_checks'),db.rpc('get_tracker_eta_baselines')]);
  if(!relevant())return;
  const shipEntries=!shipChecks.error&&Array.isArray(shipChecks.data)?shipChecks.data.map(r=>[r.container_id,{...r,kind:'one_schedule'}]):[];
  const confirmedEntries=!verified.error&&Array.isArray(verified.data)?verified.data.map(r=>[r.container_id,r]):[];
  setConfirmedEta(Object.fromEntries([...shipEntries,...confirmedEntries]));
  if(!baselines.error&&Array.isArray(baselines.data))setEtaBaselines(Object.fromEntries(baselines.data.map(b=>[b.container_id,b])));
  setData(result);setLoadedOnce(true);if(!quiet)setError('');
 }catch(e){if(!quiet&&relevant())setError(e.message||'Containers zijn niet beschikbaar.')}
 finally{if(!quiet&&--foregroundLoads.current===0)setLoading(false)}
}
useEffect(()=>{load();if(!rep)loadCatalogs()},[session.user.id,rep]);
useEffect(()=>{
 let current=true;
 const stop=watchIphoneResume(document,window,()=>{void load({quiet:true,isCurrent:()=>current});});
 return()=>{current=false;stop();};
},[session.user.id,rep]);
async function loadCatalogs(){
  // Supabase hanteert doorgaans een maximum van 1000 rijen per verzoek.
  // Haal daarom alle leveranciers op in pagina's, zodat zoeken overal in de naam werkt.
  const all=[];
  const pageSize=1000;
  for(let start=0;start<100000;start+=pageSize){
    const {data:page,error:catalogError}=await db.from('supplier_catalog')
      .select('supplier_code,supplier_name')
      .order('supplier_name').order('supplier_code')
      .range(start,start+pageSize-1);
    if(catalogError){setError('Leverancierslijst: '+catalogError.message);return}
    all.push(...(page||[]));
    if(!page||page.length<pageSize)break;
  }
  setSupplierOptions(all);
}
function storeEtaCheck(id,check){
 setEtaChecks(prev=>{
  const previous=prev[id]?.check;
  if(previous&&(!check||Date.parse(previous.attempted_at)>Date.parse(check.attempted_at)))return prev;
  return {...prev,[id]:{check,unavailable:false}};
 });
}
useEffect(()=>{
 if(!session||rep||isRepPreview||!selected||view!=='detail')return;
 let stale=false;
 db.functions.invoke('safecube-eta',{body:{action:'last_check',containerId:selected}})
  .then(({data,error})=>{
    if(stale)return;
    if(!error&&Object.hasOwn(data||{},'last_check'))storeEtaCheck(selected,data.last_check);
    else setEtaChecks(prev=>prev[selected]?.check?prev:{...prev,[selected]:{check:null,unavailable:true}});
  })
  .catch(()=>{if(!stale)setEtaChecks(prev=>prev[selected]?.check?prev:{...prev,[selected]:{check:null,unavailable:true}})});
 return()=>{stale=true};
},[session?.user?.id,selected,view,rep,isRepPreview]);
function formatLookupResult(data){
 return data?.eta?'Actuele ETA opgehaald via '+(etaLookupLabel(data.tracking?.lookup_type)||'containernummer')+': '+data.eta+(data.stored_eta!==data.eta?' (bestaande handmatige ETA behouden)':''):(data?.message||'Geen trackinggegevens beschikbaar.');
}
async function requestEta(id){
 const {data,error}=await db.functions.invoke('safecube-eta',{body:{containerId:id,manual:true}});
 if(error)throw error;
 if(data?.last_check)storeEtaCheck(id,data.last_check);
 return data;
}
async function retryEta(container){
 if(etaRetryBusy||creationLocked.current)return;setEtaRetryBusy(true);setEtaRetryNotice({id:container.id,text:'Tracking ophalen...'});
 try{const data=await requestEta(container.id);
  setEtaRetryNotice({id:container.id,text:formatLookupResult(data)});await load();
 }catch{setEtaRetryNotice({id:container.id,text:'Containertracking ophalen mislukt.'});}
 finally{setEtaRetryBusy(false);}
}
async function createContainer(e){
 e.preventDefault();if(creationLocked.current)return;
 creationLocked.current=true;
 setCreatingContainer(true);setError('');setContainerNotice('');
 let initialLoad;
 try{
  const result=await saveAndStartEta({
   values:containerValues(draft,newCarrier),
   save:async values=>{
    const {data,error}=await db.from('containers').insert(values).select('id').single();
    if(error)throw error;
    return data;
   },
   onSaved:id=>{
    setDraft(emptyContainerDraft);setNewCarrier('');
    setContainerNotice('Container opgeslagen. ETA wordt automatisch gezocht…');
    setEtaRetryNotice({id,text:'ETA wordt automatisch gezocht…'});
    initialLoad=load();
   },
   lookup:requestEta,
  });
  const resultText=result.error?'ETA ophalen is niet gelukt. Je kunt het opnieuw proberen in Details.':formatLookupResult(result.data);
  setEtaRetryNotice({id:result.id,text:resultText});
  setContainerNotice('Container opgeslagen. '+resultText);
  await initialLoad;await load();
 }catch(err){setError(err.message);}
 finally{creationLocked.current=false;setCreatingContainer(false);}
}
async function saveDetailField(containerId,supplierId,column,value){
 const {data:saved,error}=await (supplierId
  ? db.from('container_suppliers').update({[column]:value}).eq('id',supplierId).eq('container_id',containerId)
  : db.from('containers').update({[column]:value}).eq('id',containerId)).select(column).maybeSingle();
 if(error||!saved)throw new Error('Opslaan mislukt. Controleer of je nog toegang hebt en probeer het opnieuw.');
 loadEpoch.current++;
 setData(rows=>rows.map(c=>c.id!==containerId?c:supplierId
  ? {...c,container_suppliers:c.container_suppliers.map(s=>s.id===supplierId?{...s,...saved}:s)}
  : {...c,...saved}));
}
async function act(p){setError('');try{await p;await load()}catch(e){setError(e.message)}}
async function insert(table,row){const{error}=await db.from(table).insert(row);if(error)throw error}
async function update(table,id,patch){const{error}=await db.from(table).update(patch).eq('id',id);if(error)throw error}

 function toggleSupplierArticleForm(id){
   setError('');
   if(addingForSupplier===id){setAddingForSupplier(null);setLine({container_supplier_id:'',article_number:'',order_number:'',description:'',quantity:''});return}
   setAddingForSupplier(id);
   setLine({container_supplier_id:id,article_number:'',order_number:'',description:'',quantity:''});
 }
 async function addArticleToSupplier(e,supplierId){
   e.preventDefault();if(addingArticle)return;
   const article_number=line.article_number.trim(),quantity=Number(line.quantity);
   if(!article_number||line.quantity.trim()===''||!Number.isFinite(quantity)||quantity<0){setError('Vul een artikelnummer en een geldig aantal in.');return}
   setAddingArticle(true);setError('');
   try{
     const {data:created,error:insertError}=await db.from('article_lines').insert({container_supplier_id:supplierId,article_number,order_number:line.order_number.trim(),description:line.description,quantity}).select('id');
     if(insertError)throw insertError;
     if(!created?.length)throw new Error('Artikel niet toegevoegd. Controleer de INSERT-rechten in Supabase (RLS).');
     await load();
     setLine({container_supplier_id:supplierId,article_number:'',order_number:'',description:'',quantity:''});
     setArticleResetVersion(v=>v+1);
   }catch(e){setError('Artikel toevoegen mislukt: '+e.message)}
   finally{setAddingArticle(false)}
 }
async function removeSupplier(s){
  if(deletingSupplier)return;
  const count=s.article_lines?.length||0;
  const message=`Weet je zeker dat je leverancier "${s.supplier_name}" uit container ${current.container_number} wilt verwijderen?`+(count?`\n\nLet op: ook ${count} gekoppelde artikelregel(s) worden definitief verwijderd.`:'\n\nDeze leverancier heeft geen gekoppelde artikelen.');
  if(!window.confirm(message))return;
  setDeletingSupplier(s.id);
  setError('');
  try{
    // Verwijder eerst de artikelen, zodat dit ook werkt zonder ON DELETE CASCADE.
    const {data:deletedArticles,error:articleError}=await db.from('article_lines').delete().eq('container_supplier_id',s.id).select('id');
    if(articleError)throw new Error('Artikelen verwijderen mislukt: '+articleError.message);
    if((deletedArticles?.length||0)!==count)throw new Error('Niet alle artikelen konden worden verwijderd. Controleer de DELETE-rechten in Supabase (RLS) en vernieuw de pagina.');
    const {data:removed,error:supplierError}=await db.from('container_suppliers').delete().eq('id',s.id).eq('container_id',current.id).select('id');
    if(supplierError)throw new Error('Leverancier verwijderen mislukt: '+supplierError.message);
    if(!removed?.length)throw new Error('De leverancier kon niet worden verwijderd. Controleer de DELETE-rechten in Supabase (RLS).');
    if(line.container_supplier_id===s.id)setLine(v=>({...v,container_supplier_id:''}));
    await load();
  }catch(e){setError(e.message);await load()}
  finally{setDeletingSupplier(null)}
}

function beginArticleEdit(i){
  setError('');setEditingArticle(i.id);
  setArticleEdit({article_number:i.article_number||'',order_number:i.order_number||'',description:i.description||'',quantity:String(i.quantity??'')});
}
async function saveArticleEdit(i){
  if(!articleEdit||savingArticle||deletingArticle)return;
  const number=articleEdit.article_number.trim();
  const quantity=Number(articleEdit.quantity);
  if(!number||articleEdit.quantity.trim()===''||!Number.isFinite(quantity)||quantity<0){setError('Vul een artikelnummer en een geldig aantal in.');return}
  setSavingArticle(true);setError('');
  try{
    const {data:changed,error:saveError}=await db.from('article_lines').update({article_number:number,order_number:articleEdit.order_number.trim(),description:articleEdit.description,quantity}).eq('id',i.id).select('id');
    if(saveError)throw saveError;
    if(!changed?.length)throw new Error('Artikel niet gewijzigd. Controleer de UPDATE-rechten (RLS).');
    setEditingArticle(null);setArticleEdit(null);await load();
  }catch(e){setError('Artikel aanpassen mislukt: '+e.message)}
  finally{setSavingArticle(false)}
}
async function removeArticle(i){
  if(deletingArticle||savingArticle||editingArticle!==null)return;
  if(!window.confirm(`Artikel ${i.article_number||''} (order ${i.order_number||'—'}) definitief verwijderen?\n\nAlleen deze artikelregel wordt verwijderd.`))return;
  setDeletingArticle(i.id);setError('');
  try{
    const {data:removed,error:deleteError}=await db.from('article_lines').delete().eq('id',i.id).select('id');
    if(deleteError)throw deleteError;
    if(!removed?.length)throw new Error('Artikel niet verwijderd. Controleer de DELETE-rechten (RLS).');
    if(editingArticle===i.id){setEditingArticle(null);setArticleEdit(null)}
    await load();
  }catch(e){setError('Artikel verwijderen mislukt: '+e.message)}
  finally{setDeletingArticle(null)}
}
async function lookupEditedArticle(value){
  setArticleEdit(v=>v?{...v,article_number:value}:v);
  if(!value.trim())return;
  // Een exacte artikelcode vult de omschrijving aan, zonder andere velden te veranderen.
  const {data:found,error:lookupError}=await db.from('article_catalog').select('article_code,description').ilike('article_code',value.trim()).limit(1);
  if(lookupError)return;
  const match=found?.find(x=>x.article_code.toLocaleLowerCase('nl')===value.trim().toLocaleLowerCase('nl'));
  if(match)setArticleEdit(v=>v&&v.article_number===value?{...v,description:match.description||''}:v);
}
async function changeArchive(c, archived){
  if(archivingId)return;
  const question=archived
    ? `Container ${c.container_number} als gelost markeren? Deze gaat naar Archief.\n\nDe leveranciers, artikelen en statussen blijven bewaard en je kunt de container later terugzetten.`
    : `Container ${c.container_number} terugzetten naar actieve containers?`;
  if(!window.confirm(question))return;
  setArchivingId(c.id);setError('');
  try{
    const {data:changed,error:archiveError}=await db.from('containers').update({archived}).eq('id',c.id).select('id,archived');
    if(archiveError)throw archiveError;
    if(!changed?.length||changed[0].archived!==archived)throw new Error('De archiefstatus is niet gewijzigd. Controleer de UPDATE-rechten in Supabase (RLS).');
    await load();
  }catch(e){setError('Verplaatsen naar Archief of terugzetten mislukt: '+e.message)}
  finally{setArchivingId(null)}
}
function vesselFinderLink(name){
  const ship=String(name||'').trim();
  return ship?'https://www.vesselfinder.com/vessels?name='+encodeURIComponent(ship):null;
}
function VesselFinderLink({name}){
  const href=vesselFinderLink(name);
  return href?<a href={href} target="_blank" rel="noopener noreferrer" style={{fontSize:12,fontWeight:600,color:'var(--tracker-link,#075bb8)',textDecoration:'underline',marginLeft:6,whiteSpace:'nowrap'}} title={'Zoek '+name+' op VesselFinder'}>VF ↗</a>:null;
}
function contents(c){return <div style={{marginTop:14}}>{(c.container_suppliers||[]).length===0?<p style={{color:'var(--tracker-inline-66788a,#66788a)'}}>Nog geen leveranciers of artikelen toegevoegd.</p>:(c.container_suppliers||[]).map(s=><section key={s.id} className="tracker-supplier-section"><div className="between" style={{gap:12,flexWrap:'wrap',marginBottom:8}}><strong>Leverancier: {s.supplier_name}</strong><span style={{fontSize:13,color:'var(--tracker-inline-52697c,#52697c)'}}>Aanbetaald: {s.deposit_paid?'Ja':'Nee'} · Volledig betaald: {s.fully_paid?'Ja':'Nee'}</span></div>{(s.article_lines||[]).length===0?<p style={{color:'var(--tracker-inline-66788a,#66788a)',fontSize:13}}>Geen artikelen toegevoegd</p>:<div style={{overflowX:'auto'}}><table style={{width:'100%'}}><thead><tr><th>Artikel</th><th>Order</th><th>Omschrijving</th><th>Aantal</th></tr></thead><tbody>{s.article_lines.map(i=><tr key={i.id}><td>{i.article_number||'—'}</td><td>{i.order_number||'—'}</td><td>{i.description||'—'}</td><td>{i.quantity==null?'—':Number(i.quantity).toLocaleString('nl-NL')}</td></tr>)}</tbody></table></div>}</section>)}</div>}
// De eerste vier tekens zijn een eigenaarscode, geen gegarandeerde vervoerder.
const CARRIERS={MSC:'MSC',MAERSK:'Maersk',CMACGM:'CMA CGM',HAPAG:'Hapag-Lloyd',OOCL:'OOCL',COSCO:'COSCO',EVERGREEN:'Evergreen',ONE:'ONE (Ocean Network Express)',YANGMING:'Yang Ming',HMM:'HMM',ZIM:'ZIM',PIL:'PIL',WANHAI:'Wan Hai','SCAC:SCIU':'SCI (Shipping Corporation of India)'};
const OWNER_HINTS={MSCU:'MSC',MEDU:'MSC',MAEU:'MAERSK',MRKU:'MAERSK',CMAU:'CMACGM',HLCU:'HAPAG',OOLU:'OOCL',COSU:'COSCO',EGLV:'EVERGREEN',ONEU:'ONE',YMLU:'YANGMING',HMMU:'HMM',HDMU:'HMM',ZIMU:'ZIM',PCIU:'PIL',WHLU:'WANHAI',SCIU:'SCAC:SCIU'};
const TRACKING_URLS={MSC:'https://www.msc.com/en/track-a-shipment',MAERSK:'https://www.maersk.com/tracking/',CMACGM:'https://www.cma-cgm.com/ebusiness/tracking',HAPAG:'https://www.hapag-lloyd.com/en/online-business/track/track-by-container-solution.html',OOCL:'https://www.oocl.com/eng/ourservices/eservices/cargotracking/Pages/cargotracking.aspx',COSCO:'https://elines.coscoshipping.com/ebusiness/cargoTracking',EVERGREEN:'https://www.shipmentlink.com/servlet/TDB1_CargoTracking.do',ONE:'https://www.one-line.com/one-ecom/manage-shipment/cargo-tracking'};
function carrierHint(number){return OWNER_HINTS[String(number||'').trim().toUpperCase().slice(0,4)]||''}
// SCI uses the generic SCAC:SCIU tracking override supported by the Edge Function.
const SCAC={MSCU:'MSC',MAEU:'MAERSK',CMDU:'CMACGM',HLCU:'HAPAG',OOLU:'OOCL',COSU:'COSCO',EGLV:'EVERGREEN',ONEY:'ONE',YMLU:'YANGMING',HDMU:'HMM',ZIMU:'ZIM',PCIU:'PIL',WHLC:'WANHAI',SCIU:'SCAC:SCIU'};
function carrierOptions(list){const options={...CARRIERS};for(const l of list){const code=l.codes?.[0];if(code){const key=l.codes.find(c=>SCAC[c]);if(!key)options['SCAC:'+code]=l.name;}}return options;}
function recommendedCarrier(number,list,loaded){
 const n=String(number||'').replace(/\s+/g,'').toUpperCase();if(!/^[A-Z]{4}\d{7}$/.test(n))return null;
 const matches=list.flatMap(l=>[...new Set([...(l.prefixes||[]),...(l.codes||[]).filter(c=>/^[A-Z]{4}$/.test(c))])].filter(p=>n.startsWith(p)).map(p=>({l,p}))).sort((a,b)=>b.p.length-a.p.length);
 if(matches.length){const best=matches.filter(m=>m.p.length===matches[0].p.length);if(new Set(best.map(m=>m.l.name)).size===1){const l=best[0].l;const key=l.codes.find(c=>SCAC[c]);return {value:key?SCAC[key]:'SCAC:'+l.codes[0],name:l.name,prefix:best[0].p,source:'Safecube-rederijlijst'};}return null;}
 const hint=carrierHint(n);if(hint)return {value:hint,name:CARRIERS[hint],prefix:n.slice(0,4),source:'voorstel op basis van prefix'};
 return null;
}
function CarrierSuggestion({number,list,loaded,value,onUse}){const rec=recommendedCarrier(number,list,loaded);if(!rec)return /^[A-Z]{4}\d{7}$/.test(String(number||'').trim().toUpperCase())?<small>Geen eenduidig rederijvoorstel. Controleer je boeking of BL.</small>:null;return <div style={{margin:'8px 0',padding:10,background:'var(--tracker-inline-eef6ff,#eef6ff)',borderRadius:6}}><b>Aanbevolen rederij: {rec.name}</b><div style={{fontSize:12}}>Prefix {rec.prefix} · {rec.source}; controleer de vervoerder op de boeking.</div>{value!==rec.value&&<button type="button" className="secondary" onClick={()=>onUse(rec.value)}>Gebruik aanbevolen rederij</button>}</div>;}
function chosenCarrier(c){return c.carrier_override||SCAC[c.tracking_snapshot?.carrier_code]||carrierHint(c.container_number)}
function CarrierTracking({container}){
  const carrier=chosenCarrier(container);
  if(!carrier||!TRACKING_URLS[carrier])return null;
  return <a href={TRACKING_URLS[carrier]} target="_blank" rel="noopener noreferrer" title={'Open de trackingpagina van '+CARRIERS[carrier]+'; zoek op containernummer'} style={{fontSize:12,fontWeight:600,color:'var(--tracker-link,#075bb8)',textDecoration:'underline'}}>{'Track via '+CARRIERS[carrier]+' ↗'}</a>;
}
function CopyContainerNumber({number,compact=false,iconOnly=false}){
  const [copied,setCopied]=useState(false);
  async function copy(){
    try{
      await navigator.clipboard.writeText(String(number||''));
      setCopied(true);
      window.setTimeout(()=>setCopied(false),2000);
    }catch(e){
      window.prompt('Kopieer het containernummer met Ctrl+C:',String(number||''));
    }
  }
  return <button type="button" className="secondary" onClick={copy} style={{fontSize:12,padding:'6px 10px'}} title="Containernummer kopiëren" aria-label={iconOnly?(copied?"Containernummer gekopieerd":"Containernummer kopiëren"):undefined}>{iconOnly?(copied?<Check size={16} aria-hidden="true"/>:<Copy size={16} aria-hidden="true"/>):copied?'Gekopieerd ✓':compact?'Nr.':'Containernummer kopiëren'}</button>;
}
function CopyVesselName({name,compact=false,iconOnly=false}){
  const [copied,setCopied]=useState(false);
  async function copy(){
    const ship=String(name||'').trim();
    if(!ship)return;
    try{
      await navigator.clipboard.writeText(ship);
      setCopied(true);
      window.setTimeout(()=>setCopied(false),2000);
    }catch(e){
      window.prompt('Kopieer de bootnaam met Ctrl+C:',ship);
    }
  }
  return <button type="button" className="secondary" disabled={!String(name||'').trim()} onClick={copy} style={{fontSize:12,padding:'6px 10px'}} title="Bootnaam kopiëren" aria-label={iconOnly?(copied?"Bootnaam gekopieerd":"Bootnaam kopiëren"):undefined}>{iconOnly?(copied?<Check size={16} aria-hidden="true"/>:<Ship size={17} aria-hidden="true"/>):copied?'Gekopieerd ✓':compact?'Boot':'Bootnaam kopiëren'}</button>;
}
function DashboardTrackingActions({container,representative=false,brand}){
  const carrier=representative?brand?.key:chosenCarrier(container);
  const vessel=container.tracking_snapshot?.vessel||container.vessel;
  const carrierLink=carrier?TRACKING_URLS[carrier]:null;
  return <div className="tracker-card-actions" aria-label="Tracking en kopieren">
    <button type="button" className="tracker-card-map-link" disabled={!String(vessel||'').trim()} title={vessel?'Toon '+vessel+' op de wereldkaart':'Geen schip bekend'} aria-label={vessel?'Toon '+vessel+' op de wereldkaart':'Geen schip bekend'} onClick={()=>openShipOnMap(container)}><Globe2 size={16} aria-hidden="true"/></button>
    {carrierLink?<a href={carrierLink} target="_blank" rel="noopener noreferrer" title={'Track container bij '+CARRIERS[carrier]} aria-label={'Track container bij '+CARRIERS[carrier]}><ExternalLink size={16} aria-hidden="true"/></a>:<a role="link" aria-disabled="true" aria-label="Rederijtracking niet beschikbaar" title={representative?"Rederij niet bevestigd":"Kies eerst een rederij in Details"}><ExternalLink size={16} aria-hidden="true"/></a>}
    <span className="tracker-small-copy"><CopyContainerNumber number={container.container_number} compact iconOnly/></span>
    <span className="tracker-small-copy"><CopyVesselName name={vessel} compact iconOnly/></span>
  </div>;
}
function StatusIndicator({label,shortLabel,checked}){return <span title={label+': '+(checked?'Ja':'Nee')} style={{display:'inline-flex',alignItems:'center',gap:5,fontSize:11,color:checked?'var(--tracker-success,#176b4d)':'var(--tracker-inline-65758a,#65758a)',whiteSpace:'nowrap'}}><span className="tracker-status-symbol" aria-hidden="true" style={{display:'inline-flex',alignItems:'center',justifyContent:'center',width:16,height:16,borderRadius:4,background:checked?'var(--tracker-success-bg,#e2f5eb)':'var(--tracker-raised-alt,#f6f8fb)',fontWeight:800,fontSize:12}}>{checked?'✓':'–'}</span><span className="tracker-status-label">{label}</span>{shortLabel&&<span className="tracker-status-short" aria-hidden="true">{shortLabel}</span>}</span>}
function EtaSuccessDot({container,hideTitle=false}){
 const check=confirmedEta[container.id];
 const time=formatTrackerTime(check?.attempted_at);
 if(!check||!time||!container.eta||container.eta!==check.eta||container.archived)return null;
 const viaSchedule=check.kind==='one_schedule';
 const label=viaSchedule?'ETA opgehaald via ONE-vaarschema op '+time+' · niet bevestigd op containerniveau':container.tracking_snapshot?.status==='DELIVERED'
  ?'Aankomst bevestigd via '+(container.tracking_snapshot?.source||'Safecube')+' op '+time+' · laatst getoonde ETA'
  :'ETA succesvol opgehaald op '+time;
 return <><span className="tracker-eta-success-dot" role="img" aria-label={label} title={hideTitle?undefined:label}/>
  {viaSchedule&&<small className="tracker-eta-one-source" title={hideTitle?undefined:label}>ONE-vaarschema</small>}</>;
}
function identifyCarrier(c){return carrierBrand(c,carrierOptions(sealines),SCAC);}
function dashboardCard(c){
 const formatDate=value=>value?new Date(value+'T12:00:00').toLocaleDateString('nl-NL'):'—';
 // Use only the same allowlisted carrier fields that the representative feed returns.
 const brand=repDashboard?carrierBrand({carrier_override:c.carrier_override,
   tracking_snapshot:{carrier:c.tracking_snapshot?.carrier,carrier_code:c.tracking_snapshot?.carrier_code}},CARRIERS,SCAC):identifyCarrier(c);
 const groups=(c.container_suppliers||[]).filter(s=>!repDashboard||s.article_lines?.length);
 const cartons=c.total_cartons;
 const cartonLabel=!repDashboard&&Number.isSafeInteger(cartons)&&cartons>=0
   ? cartons.toLocaleString('nl-NL')+(cartons===1?' doos':' dozen') : null;

 if(testV2)return <article key={c.id} className="tracker-container-card v2-card">
  <div className="tracker-card-header">
   <div className="tracker-card-identity"><CarrierCardMark identity={brand}/><div className="tracker-card-name"><h3>{c.container_number}</h3></div></div>
   <DashboardTrackingActions container={c} representative={false} brand={brand}/>
  </div>
  <div className="v2-dates">
   <div><EtaSuccessDot container={c}/><div>ETA<strong>{formatDate(c.eta)}</strong></div></div>
   <div><Calendar size={18}/><div>Losdatum<strong>{formatDate(c.unloading_date)}</strong></div></div>
  </div>
  <div className="v2-meta"><span><FileText size={16}/>BL: {c.bl_number||'—'}</span><span><Ship size={17}/>Schip: {c.tracking_snapshot?.vessel||c.vessel||'—'}</span></div>
  <div className="v2-status">
   {[['Vrij',c.released],['EMQ',c.documents_emq],['Lossen',c.unloading_planned],['Kostprijs',c.cost_price_checked]].map(([label,done])=>
    <span key={label} data-done={!!done} aria-label={label+(done?': Ja':': Nee')}>{label}</span>)}
   {cartonLabel&&<b><Box size={15}/>{cartonLabel}</b>}
  </div>
  <div className="v2-groups">{groups.length?groups.map((s,index)=><div key={s.id??index}>
   <strong>{s.supplier_name}</strong>
   {s.article_lines?.length?s.article_lines.map(i=><span key={i.id}>{i.article_number||'—'}</span>):'Geen artikelen'}
  </div>):'Geen leveranciers'}</div>
  <button type="button" className="v2-details" onClick={()=>openDetails(c.id)}><Info size={19}/>Details</button>
 </article>;
 const cardMeta=<dl className="tracker-card-meta">
   {repDashboard?<div><dt>Haven</dt><dd title={port(c)}>{port(c)}</dd></div>:<div><dt>BL</dt><dd title={c.bl_number||undefined}>{c.bl_number||'—'}</dd></div>}
   <div><dt>Schip</dt><dd title={c.tracking_snapshot?.vessel||c.vessel||undefined}>{c.tracking_snapshot?.vessel||c.vessel||'—'}</dd></div>
  </dl>;
 const cartonCount=cartonLabel&&<span className="tracker-card-cartons" title="Totaal aantal dozen">{cartonLabel}</span>;
 const missingDate=quietDashboard?'Niet bekend':'—';
 return <article key={c.id} className="tracker-container-card">
  <div className="tracker-card-header">
   <div className="tracker-card-identity"><CarrierCardMark identity={brand}/><div className="tracker-card-name"><h3>{c.container_number}</h3>{brand&&<span className="tracker-card-name-carrier" title={brand.name}>{brand.name}</span>}{quietDashboard&&cartonCount}</div></div>
   <DashboardTrackingActions container={c} representative={repDashboard} brand={brand}/>
  </div>
  <div className="tracker-card-dates">
   <div><small>{quietDashboard?'ETA haven':'Verwachte aankomst'}</small>{desktop?<EtaBaselineHover container={c} baseline={etaBaselines[c.id]} check={confirmedEta[c.id]}>{c.eta?formatDate(c.eta):missingDate} <EtaSuccessDot container={c} hideTitle/></EtaBaselineHover>:<strong>{c.eta?formatDate(c.eta):missingDate} <EtaSuccessDot container={c}/></strong>}</div>
   <div><small>Losdatum</small><strong>{c.unloading_date?formatDate(c.unloading_date):missingDate}</strong></div>
  </div>

  {!quietDashboard&&cardMeta}
  <div className={'tracker-card-status'+(cartonLabel&&!quietDashboard?' tracker-card-status-with-cartons':'')}>
   {!repDashboard&&<><StatusIndicator label="Vrijgegeven" shortLabel="Vrij" checked={!!c.released}/>
   <StatusIndicator label="Documenten EMQ" shortLabel="EMQ" checked={!!c.documents_emq}/></>}
   <StatusIndicator label="Lossen ingepland" shortLabel="Lossen" checked={!!c.unloading_planned}/>
   {!repDashboard&&<StatusIndicator label="Controle kostprijs" shortLabel="Kostprijs" checked={!!c.cost_price_checked}/>}
   {!quietDashboard&&cartonCount}
  </div>
  <div className="tracker-card-suppliers">
   {!quietDashboard&&<small>{repDashboard?'Artikelen':'Leveranciers en artikelen'}</small>}
   <div>
    {groups.length===0?<span className="tracker-supplier-empty">{repDashboard?'Geen artikelen':'Geen leveranciers'}</span>:groups.map((s,index)=><div key={s.id??s.article_lines?.[0]?.id??index} className="tracker-supplier">{!repDashboard&&<strong>{s.supplier_name}</strong>}{(s.article_lines||[]).length===0?<div className="tracker-supplier-empty">Geen artikelen</div>:s.article_lines.map(i=><div key={i.id} className="tracker-article-number" {...(articleHoverDashboard?getHoverArticleData(i):{})}>{i.article_number||'—'}</div>)}</div>)}
   </div>
  </div>
  {quietDashboard&&cardMeta}
  <div className="tracker-card-footer">
   <button type="button" className="secondary tracker-details-button tracker-open-details" aria-label={repDashboard?'Details '+c.container_number:undefined} onClick={()=>openDetails(c.id)}>Details <ArrowUpRight size={14} aria-hidden="true"/></button>
   {!repDashboard&&archiveButton(c,true)}
  </div>
 </article>
}
function containerOverview(c, archived=false){return <article key={c.id} style={{marginBottom:16}}><div className="between" style={{gap:16,flexWrap:'wrap',alignItems:'flex-start'}}><div><h3 style={{margin:'0 0 12px'}}>{c.container_number}</h3>{identifyCarrier(c)&&<p className="tracker-overview-carrier"><CarrierBrand identity={identifyCarrier(c)}/></p>}<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(170px,1fr))',gap:12}}><div><small>{trackingReferenceLabel}</small><div><strong>{c.bl_number||'Niet ingevuld'}</strong></div></div><div><small>Boot</small><div><strong>{c.vessel||'Niet ingevuld'}</strong><VesselFinderLink name={c.vessel}/></div></div><div><small>ETA</small><div><strong>{c.eta?new Date(c.eta+'T12:00:00').toLocaleDateString('nl-NL'):'Niet ingevuld'}</strong></div></div></div></div><div style={{display:'flex',gap:8,flexWrap:'wrap'}}><button type="button" className="secondary tracker-open-details" onClick={()=>openDetails(c.id)}>Details openen</button>{archiveButton(c,!archived)}</div></div>{contents(c)}</article>}
async function removeActiveContainer(container){
 const id=await deleteActiveContainer(db,container.id);
 loadEpoch.current++;
 setData(rows=>rows.filter(r=>r.id!==id));
 setSelected(previous=>previous===id?null:previous);
 setDeletingContainer(null);
 setDeleteNotice('Container '+container.container_number+' verwijderd.');
}
function archiveButton(c, archived){return <button type="button" className={archived?'secondary tracker-unloaded-button':'secondary'} disabled={archivingId!==null} onClick={()=>changeArchive(c,archived)}>{archivingId===c.id?'Bezig...':archived?'Gelost':'Terugzetten'}</button>}
const current=data.find(x=>x.id===selected&&(!unloadingTarget||!x.archived));
useEffect(()=>{
 if(view!=='detail'||!unloadingTarget||current?.id!==unloadingTarget||scrolledUnloadingTarget.current===unloadingTarget)return;
 const frame=requestAnimationFrame(()=>{
  const heading=document.getElementById('tracker-losinstructies');
  if(heading){scrolledUnloadingTarget.current=unloadingTarget;heading.focus({preventScroll:true});heading.scrollIntoView({block:'start'});}
 });
 return()=>cancelAnimationFrame(frame);
},[view,unloadingTarget,current?.id]);
const linkedDetailsStatus=unloadingTarget
 ? <p role="status">{error?'De container kon niet worden opgehaald. Ververs de tracker en probeer opnieuw.':loadedOnce?'Deze container is niet beschikbaar. Controleer de link of vraag Inkoop.':'Losinstructies laden…'}</p>
 : null;
const voyageEstimate=!rep&&current?currentVoyageSchedule(current):null,active=data.filter(c=>!c.archived).sort((a,b)=>{const date=c=>c.unloading_planned&&c.unloading_date?c.unloading_date:c.eta||'9999-12-31';return date(a).localeCompare(date(b))||String(a.container_number).localeCompare(String(b.container_number),'nl')});const searchTerm=visibleDashboardQuery.trim().toLocaleLowerCase('nl');
const dashboardByEta=[...active].sort(compareDashboardContainers);
const dashboardResults=searchTerm?dashboardByEta.filter(c=>{
  const fields=[c.container_number,c.vessel,...(repDashboard?[c.tracking_snapshot?.vessel]:[c.bl_number])];
  for(const supplier of (c.container_suppliers||[])){
    for(const article of (supplier.article_lines||[])){
      fields.push(article.article_number);if(!repDashboard)fields.push(article.order_number);
    }
  }
  return fields.some(value=>String(value??'').toLocaleLowerCase('nl').includes(searchTerm));
}):dashboardByEta;
const supplierMatches=supplierOptions.filter(x=>(x.supplier_name+' '+x.supplier_code).toLocaleLowerCase('nl').includes(supplierQuery.trim().toLocaleLowerCase('nl'))).slice(0,40);
const navigation=rep?[
 ['search',Search,'Artikel zoeken'],['dashboard',LayoutDashboard,'Dashboard'],['world-map',Globe2,'Wereldkaart']
]:[
 ['dashboard',LayoutDashboard,'Dashboard'],['world-map',Globe2,'Wereldkaart'],['containers',Box,'Containers'],
 ['archived',Archive,'Archief'],['loas',FileText,'LOA’s'],['detail',ClipboardList,'Details'],
 ...(commodityPricesEnabled&&!rep?[['commodity-prices',ClipboardList,'Grondstofprijzen kunststof'],['paper-prices',ClipboardList,'Grondstofprijzen papier'],['freight-prices',Box,'Containerprijzen']]:[]),
 ...(canLosCalendar?[[LOS_CALENDAR,Calendar,'Loskalender · Test']]:[]),
 ...(canStats?[[STATS_2027,ClipboardList,'Statistieken 2027']]:[]),
 ...(canQuietDashboard?[[QUIET_DASHBOARD,LayoutDashboard,'Dashboard test · Rustige kaarten']]:[]),
  ...(canArticleHoverDashboard?[[ARTICLE_HOVER_DASHBOARD,LayoutDashboard,'Dashboard test · Artikeltips']]:[]),
 ...(blPreviewEnabled?[[BL_PREVIEW,FileText,'Aanmaken vanuit B/L']]:[]),
 ...(previewEnabled?[[REP_START_PREVIEW,Search,'Startpagina vertegenwoordigers']]:[]),
 ...(dashboardPreviewEnabled?[[REP_DASHBOARD_PREVIEW,LayoutDashboard,'Dashboard vertegenwoordigers']]:[])
];
function renderSupplierArticles(s){
 const headings=['Artikel','Order','Omschrijving','Aantal'];
 const inputWidths=[125,115,190,85];
 const fieldNames=['article_number','order_number','description','quantity'];
 const fieldLabels=['Artikelnummer','Ordernummer','Omschrijving','Aantal'];
 const rows=s.article_lines.map(i=>{
  const editing=editingArticle===i.id&&articleEdit!==null;
  const quantity=i.quantity==null?'—':Number(i.quantity).toLocaleString('nl-NL');
  const values=[i.article_number,i.order_number,i.description,quantity];
  const fields=editing?fieldNames.map((field,k)=><input key={field}
   aria-label={fieldLabels[k]+' aanpassen'} type={k===3?'number':'text'}
   min={k===3?0:undefined} required={k===3} value={articleEdit[field]}
   onChange={e=>setArticleEdit(v=>({...v,[field]:e.target.value}))}
   onBlur={k===0?e=>{if(e.target.value.trim()!==i.article_number)lookupEditedArticle(e.target.value)}:undefined}
   style={desktop?{minWidth:inputWidths[k]}:undefined}/>):values;
  const actions=<div className={desktop?undefined:'tracker-mobile-article-actions'} style={desktop?{display:'flex',gap:6,flexWrap:'wrap'}:undefined}>
   {editing?<><button type="button" disabled={savingArticle} onClick={()=>saveArticleEdit(i)}>{savingArticle?'Opslaan...':'Opslaan'}</button>
    <button type="button" className="secondary" disabled={savingArticle} onClick={()=>{setEditingArticle(null);setArticleEdit(null)}}>Annuleren</button></>
   :<><button type="button" className="secondary" disabled={savingArticle||deletingArticle!==null||editingArticle!==null} onClick={()=>beginArticleEdit(i)}>Aanpassen</button>
    <button type="button" className="secondary" style={{color:'var(--tracker-danger,#b42318)'}} disabled={savingArticle||deletingArticle!==null} onClick={()=>removeArticle(i)}>{deletingArticle===i.id?'Verwijderen...':'Verwijderen'}</button></>}
  </div>;
  if(desktop)return <tr key={i.id}>{fields.map((value,k)=><td key={fieldNames[k]}>{value}</td>)}<td className="tracker-article-note-cell"><InlineUnloadingNote line={i} save={saveNote}/></td><td>{actions}</td></tr>;
  return <li key={i.id} className="tracker-mobile-article">
   {editing?<div className="tracker-mobile-article-edit">{fields.map((input,k)=><label key={fieldNames[k]}>{fieldLabels[k]}{input}</label>)}</div>
   :<><div className="tracker-mobile-article-top"><strong>{i.article_number||'—'}</strong><span>{quantity}{i.quantity==null?'':Number(i.quantity)===1?' stuk':' stuks'}</span></div>
    {i.description&&<p className="tracker-mobile-article-description">{i.description}</p>}
    {i.order_number&&<p className="tracker-mobile-article-order"><span>Order</span> {i.order_number}</p>}</>}
   {actions}
  </li>;
 });
 if(!desktop)return rows.length?<ul className="tracker-mobile-article-list" aria-label="Artikelen">{rows}</ul>:<p>Geen artikelen toegevoegd.</p>;
 return <div style={{overflowX:'auto'}}><table className="tracker-desktop-article-table"><thead><tr>{headings.map(label=><th key={label}>{label}</th>)}<th className="tracker-article-note-cell">Losinstructies</th><th style={{minWidth:200}}>Acties (artikel)</th></tr></thead><tbody>{rows}</tbody></table></div>;
}
const repSearchPage=(rep&&view==='search')||(isRepPreview&&view===REP_START_PREVIEW);
const quietMobileSearch=repSearchPage&&!desktop;
const repMobileStart=rep&&!desktop&&view==='search';
const mobileNav=(rep?['dashboard','search','world-map']:['dashboard','containers','world-map']).map(key=>rep&&key==='search'?['search',House,'Startpagina']:navigation.find(([id])=>id===key));
const splitSidebar=commodityPricesEnabled&&!rep;
const primarySidebarIds=['dashboard','world-map',...(canLosCalendar?[LOS_CALENDAR]:[]),'containers','archived','detail'];
const primarySidebar=splitSidebar?primarySidebarIds.map(id=>navigation.find(([key])=>key===id)):navigation;
// Keep preview routes registered; hide their sidebar entries only for Mike on desktop.
const hideMikeDesktopPreviews=desktop&&!rep&&dashboardPreviewEnabled===true;
const hiddenMikeDesktopSidebarIds=new Set([REP_DASHBOARD_PREVIEW,REP_START_PREVIEW,BL_PREVIEW,ARTICLE_HOVER_DASHBOARD,QUIET_DASHBOARD]);
const secondarySidebar=splitSidebar?navigation.filter(([id])=>!primarySidebarIds.includes(id)&&(!hideMikeDesktopPreviews||!hiddenMikeDesktopSidebarIds.has(id))).reverse():[];
const visiblePrimarySidebar=hideMikeDesktopPreviews?primarySidebar.filter(([id])=>!hiddenMikeDesktopSidebarIds.has(id)):primarySidebar;
const renderSidebarLink=([k,Icon,label])=><button type="button" onClick={()=>changeView(k)} key={k} className={[REP_START_PREVIEW,REP_DASHBOARD_PREVIEW].includes(k)?'tracker-rep-preview-link':undefined} title={sidebarCollapsed?label:undefined} aria-current={(k===REP_START_PREVIEW?isRepSearchPreview:k===REP_DASHBOARD_PREVIEW?isRepDashboardPreview:view===k&&!isRepPreview)?'page':undefined} aria-label={label}><Icon size={18} aria-hidden="true"/><span className="tracker-nav-label">{label}</span></button>;

return <DesktopBoat forceIdleMotion={desktop&&!rep&&dashboardPreviewEnabled===true} busy={loading||(view==='detail'&&etaRetryBusy)||(view==='containers'&&creatingContainer)}><main className="tracker-app-shell" data-testv2={testV2||undefined} data-rep-mobile-start={repMobileStart||undefined}>
 {!repMobileStart&&<header className={'tracker-mobile-top'+(view==='world-map'?' tracker-mobile-top-map':'')}><button type="button" className="secondary" aria-label="Menu openen" onClick={()=>drawer.current?.showModal()}><Menu size={23} aria-hidden="true"/></button>{!quietMobileSearch&&<><strong>Container Tracker</strong>{view==='world-map'&&!desktop?<div ref={setMapMobileToolbar}/>:<span>{rep?'Vertegenwoordiger':'Inkoop'}</span>}</>}</header>}
 <dialog ref={drawer} className="tracker-mobile-drawer" aria-label="Menu" onClick={e=>{if(e.target===drawer.current)drawer.current.close()}}>
  <div className="tracker-mobile-drawer-body">
   <header><strong>Container Tracker</strong><button type="button" className="secondary" aria-label="Menu sluiten" onClick={()=>drawer.current.close()}><X size={20}/></button></header>
   <nav aria-label="Menu">{navigation.filter(([id])=>['search','archived','loas',REP_START_PREVIEW,REP_DASHBOARD_PREVIEW].includes(id)).map(([id,Icon,label])=><button type="button" className="secondary" key={id} onClick={()=>changeView(id)}><Icon size={18} aria-hidden="true"/>{label}</button>)}
   {canTestV2&&<button type="button" className="secondary" onClick={()=>changeView('testv2')}><LayoutDashboard size={18} aria-hidden="true"/>Dashboard TESTV2</button>}
   {quietMobileSearch&&isRepPreview&&<button type="button" className="secondary" onClick={()=>changeView('dashboard')}><ChevronLeft size={18} aria-hidden="true"/>Terug naar Inkoop</button>}
   <button type="button" className="secondary" onClick={signOut}><LogOut size={18} aria-hidden="true"/>Uitloggen</button></nav>
  </div>
 </dialog>
 <nav className="tracker-mobile-tabs" aria-label="Mobiele navigatie">{mobileNav.map(([id,Icon,label])=><button type="button" key={id} onClick={()=>changeView(id)} aria-label={label} aria-current={(view===id||(view==='detail'&&origin===id))?'page':undefined}><Icon size={21} aria-hidden="true"/>{!quietMobileSearch&&<span>{label}</span>}</button>)}</nav>
 <div className={'tracker-layout'+(sidebarCollapsed?' tracker-layout-collapsed':'')}>
  <aside className="tracker-sidebar">
   <div className="tracker-sidebar-scroll">
   <div className="tracker-sidebar-top">
    <span className="tracker-brand-mark"><Ship size={23} aria-hidden="true"/></span>
    <div className="tracker-sidebar-brand">Container Tracker<small>Inkoop · Logistiek</small></div>
    <button type="button" className="tracker-sidebar-collapse" onClick={()=>setSidebarCollapsed(v=>!v)} title={sidebarCollapsed?'Zijbalk uitklappen':'Zijbalk inklappen'} aria-label={sidebarCollapsed?'Zijbalk uitklappen':'Zijbalk inklappen'} aria-expanded={!sidebarCollapsed}>{sidebarCollapsed?<ChevronRight size={17}/>:<ChevronLeft size={17}/>}</button>
   </div>
   <nav aria-label="Hoofdnavigatie" style={splitSidebar&&!hideMikeDesktopPreviews?{borderBottom:'1px solid var(--mocha-surface1,#45475a)',paddingBottom:12}:undefined}>{visiblePrimarySidebar.map(renderSidebarLink)}</nav>
   {splitSidebar&&<nav aria-label="Overige pagina’s" style={{marginTop:'auto'}}>{secondarySidebar.map(renderSidebarLink)}</nav>}
   </div>
   <nav className="tracker-sidebar-session" aria-label="Sessie">
    <button type="button" className="tracker-signout" aria-label="Uitloggen" title={sidebarCollapsed?'Uitloggen':undefined} onClick={signOut}>
     <LogOut size={18} aria-hidden="true"/><span className="tracker-nav-label">Uitloggen</span>
    </button>
   </nav>
  </aside>
  <div className="tracker-workspace">
   <div className="tracker-content">
    {error&&<p className="error" role="alert">{error}</p>}{loading&&!repSearchPage&&<p role="status">Laden…</p>}
    {commodityPricesEnabled&&!rep&&view==='commodity-prices'&&<React.Suspense fallback={<BoatLoadingText>Prijzen laden…</BoatLoadingText>}><CommodityPrices/></React.Suspense>}
    {commodityPricesEnabled&&!rep&&view==='paper-prices'&&<React.Suspense fallback={<BoatLoadingText>Prijzen laden…</BoatLoadingText>}><PaperPrices/></React.Suspense>}
    {commodityPricesEnabled&&!rep&&view==='freight-prices'&&<React.Suspense fallback={<BoatLoadingText>Prijzen laden…</BoatLoadingText>}><FreightTrend db={db}/></React.Suspense>}
    {blPreviewEnabled&&view===BL_PREVIEW&&<React.Suspense fallback={<BoatLoadingText>B/L-proef laden…</BoatLoadingText>}><BlPreviewPage/></React.Suspense>}
    {canStats&&view===STATS_2027&&<Stats2027 db={db} identifyCarrier={identifyCarrier}/>}
    {canLosCalendar&&view===LOS_CALENDAR&&<LosCalendar containers={data} week={losCalendarWeek} setWeek={setLosCalendarWeek} identifyCarrier={identifyCarrier} onDetails={openDetails} loading={loading||(!loadedOnce&&!error)} hasLoadError={Boolean(error)}/>}
    {!rep&&view==='loas'&&<LoaPage db={db} carriers={Object.values(carrierOptions(sealines))}/>}
    {view==='world-map'&&<React.Suspense fallback={<BoatLoadingText>Wereldkaart laden…</BoatLoadingText>}><WorldMap key={session.user.id} accountId={session.user.id} db={db} containers={data} loading={loading} onDetails={openDetails} compact={!desktop} mobileToolbar={mapMobileToolbar} focusRequest={mapFocus}/></React.Suspense>}
    {isRepPreview&&!quietMobileSearch&&<div className="tracker-rep-preview-bar"><span>Voorbeeld · Vertegenwoordigers</span><button type="button" className="secondary" onClick={()=>changeView('dashboard')}><ChevronLeft size={16} aria-hidden="true"/>Terug naar Inkoop</button></div>}
    {repSearchPage&&<RepresentativeSearch db={db} containers={data} query={repQuery} setQuery={setRepQuery} loading={loading} hasLoadError={Boolean(error)} onDetails={openDetails} formatDate={formatTrackerDate} renderEtaStatus={c=><EtaSuccessDot container={c}/>}/>}
    {(rep||isRepPreview)&&view==='detail'&&(!current?(linkedDetailsStatus||<p>Kies eerst een container.</p>):<section>
     <div className="tracker-dashboard-heading tracker-detail-heading"><h1>{current.container_number}</h1><button type="button" className="secondary" onClick={()=>changeView(origin)}>Terug{origin==='search'||isRepSearchPreview?' naar zoeken':origin===REP_DASHBOARD_PREVIEW?' naar dashboard':''}</button></div>
     <article><h3>Containerstatus</h3><dl className="tracker-detail-facts"><div><dt>Verwachte aankomst in de haven</dt><dd>{current.eta?formatTrackerDate(current.eta):'Nog geen ETA'}</dd></div><div><dt>Bestemmingshaven</dt><dd>{port(current)}</dd></div><div><dt>Geplande losdatum</dt><dd>{formatTrackerDate(current.unloading_date)}</dd></div></dl></article>
     <h2 id="tracker-losinstructies" tabIndex={unloadingTarget?-1:undefined}>Artikelen</h2>{current.container_suppliers.flatMap(s=>s.article_lines).map(i=><article key={i.id} className={'tracker-note-card'+(desktop?' tracker-rep-note-row':'')}>{isRepSearchPreview
      ? <><div><h3>{i.article_number}</h3><p>{i.description} · {Number(i.quantity).toLocaleString('nl-NL')} stuks</p></div><div><h4>Losinstructies</h4><p className="tracker-inline-note-text">{i.unloading_instructions||'Geen losinstructies ingevuld.'}</p></div></>
      : desktop
      ? <><div><h3>{i.article_number}</h3><p>{i.description} · {Number(i.quantity).toLocaleString('nl-NL')} stuks</p></div><div><h4>Losinstructies</h4><InlineUnloadingNote line={i} save={saveNote}/></div></>
      : <><h3>{i.article_number}</h3><p>{i.description} · {Number(i.quantity).toLocaleString('nl-NL')} stuks</p><UnloadingNote line={i} save={saveNote}/></>}</article>)}
    </section>)}
    {(testV2||quietDashboard||articleHoverDashboard||view==='dashboard'||isRepDashboardPreview&&view===REP_DASHBOARD_PREVIEW)&&<>
     <section className="tracker-flat-dashboard" data-quiet-dashboard={quietDashboard||undefined} aria-labelledby="tracker-dashboard-title">
      {desktop&&!quietDashboard&&<p className="tracker-eyebrow tracker-dashboard-path">Werkruimte / Dashboard</p>}
      <div className="tracker-dashboard-heading"><h1 id="tracker-dashboard-title">Containerdashboard</h1>{(quietDashboard||articleHoverTest)&&<span className="quiet-dashboard-badge">{articleHoverTest?'Testpagina · Artikeltips':'Testpagina'}</span>}</div>
      <div className="tracker-search">
       <div className="tracker-search-field"><Search size={18} aria-hidden="true"/><input id="dashboard-search" type="search" aria-label="Zoeken op dashboard" placeholder={desktop?(repDashboard?'Zoek op container, schip of artikel':'Zoek op container, B/L, boeking, schip, artikel of order'):'Zoek in containers'} value={visibleDashboardQuery} onChange={e=>{setVisibleDashboardQuery(e.target.value)}}/></div>
       {visibleDashboardQuery&&<button type="button" className="secondary" onClick={()=>{setVisibleDashboardQuery('')}}><X size={15} aria-hidden="true"/>Wissen</button>}
      </div>

      {!loading&&dashboardResults.length===0&&<div className="tracker-empty"><Box size={28} aria-hidden="true"/><h3>{active.length===0?'Geen actieve containers':'Geen containers gevonden'}</h3><p>{active.length===0?'Nieuwe containers verschijnen hier.':'Probeer een ander deel van de naam of het nummer.'}</p></div>}
      {articleHoverDashboard?<ArticleHoverGrid>{dashboardResults.map(dashboardCard)}</ArticleHoverGrid>:<div className="container-dashboard-grid">{dashboardResults.map(dashboardCard)}</div>}
     </section>
    </>}
{!rep&&view==='containers'&&<><h2>Nieuwe container</h2><p style={{fontSize:13}}>Na opslaan zoekt Tracking One op containernummer, B/L en boekingsnummer. Zo nodig volgt het vaarschema, daarna Safecube. Dit kan tegoed gebruiken.</p>{containerNotice&&<p role="status">{containerNotice}</p>}<form className="grid" onSubmit={createContainer}><label>Containernummer<input required autoCapitalize="characters" autoCorrect="off" value={draft.container_number} onChange={e=>setDraft({...draft,container_number:e.target.value})}/></label><div><label>{trackingReferenceLabel} (optioneel)<input aria-describedby="new-reference-help" type="text" autoCapitalize="characters" autoCorrect="off" maxLength={100} value={draft.bl_number} onChange={e=>setDraft({...draft,bl_number:e.target.value})}/></label><small id="new-reference-help" style={{display:"block",marginTop:5}}>Gebruik het nummer van de rederij, niet de interne referentie van je leverancier of expediteur.</small></div><label>Rederij<select value={newCarrier} onChange={e=>setNewCarrier(e.target.value)}><option value="">Automatisch herkennen (kan onjuist zijn)</option>{Object.entries(carrierOptions(sealines)).map(([code,name])=><option key={code} value={code}>{name}</option>)}</select></label><div className="tracker-create-voyage">
 <p>Schip en voyage (optioneel; het vaarschema is nog niet aangesloten)</p>
 <div className="grid">
  <label>Scheepsnaam<input type="text" maxLength={150} value={draft.vessel} onChange={e=>setDraft({...draft,vessel:e.target.value})}/></label>
  <label>Voyagenummer<input type="text" maxLength={40} autoCapitalize="characters" autoCorrect="off" spellCheck={false} placeholder="bijv. 014W" value={draft.voyage_number} onChange={e=>setDraft({...draft,voyage_number:e.target.value})}/></label>
  <label>Loshavencode (UN/LOCODE)<input type="text" maxLength={5} autoCapitalize="characters" autoCorrect="off" spellCheck={false} placeholder="bijv. NLRTM" value={draft.discharge_port_code} onChange={e=>setDraft({...draft,discharge_port_code:e.target.value})}/></label>
 </div>
</div><CarrierSuggestion number={draft.container_number} list={sealines} loaded={sealinesLoaded} value={newCarrier} onUse={setNewCarrier}/><button disabled={creatingContainer}>{creatingContainer?'Bezig met opslaan of zoeken…':'Container toevoegen'}</button></form><div className="tracker-active-container-heading"><h2>Actieve containers</h2><CambayExport db={db}/></div>{deleteNotice&&<p role="status">{deleteNotice}</p>}{active.length===0&&<p>Geen actieve containers.</p>}{active.map(c=><article key={c.id}><div className="between" style={{gap:12,flexWrap:'wrap'}}><div><b>{c.container_number}</b> · {c.vessel||'Boot onbekend'} · {c.container_suppliers.length} leveranciers{identifyCarrier(c)&&<p className="tracker-overview-carrier"><CarrierBrand identity={identifyCarrier(c)}/></p>}</div><div style={{display:'flex',gap:8,flexWrap:'wrap'}}><button className="secondary tracker-open-details" onClick={()=>openDetails(c.id)}>Details</button>{archiveButton(c,true)}<button type="button" className="secondary tracker-delete-trigger" aria-label={'Verwijder container '+c.container_number} disabled={archivingId!==null||loading} onClick={()=>{setDeleteNotice('');setDeletingContainer(c)}}>Verwijderen</button></div></div></article>)}
{deletingContainer&&<DeleteContainerDialog key={deletingContainer.id} container={deletingContainer} onRemove={removeActiveContainer} onCancel={()=>setDeletingContainer(null)} onDocuments={id=>{setDeletingContainer(null);openDetails(id)}}/>}</>}
{!rep&&view==='archived'&&<><h2>Gearchiveerde containers</h2><p>Gearchiveerde containers blijven bewaard en kunnen worden teruggezet.</p>{data.filter(c=>c.archived).length===0&&<p>Het archief is nog leeg.</p>}{data.filter(c=>c.archived).map(c=>containerOverview(c,true))}</>}
{!rep&&!isRepPreview&&view==='detail'&&(!current?(linkedDetailsStatus||<p>Kies eerst een container op het dashboard.</p>):<>
 <div className="tracker-dashboard-heading tracker-detail-heading"><h2>{current.container_number}</h2><button className="secondary" onClick={()=>changeView(origin===LOS_CALENDAR&&canLosCalendar?LOS_CALENDAR:origin===ARTICLE_HOVER_DASHBOARD&&canArticleHoverDashboard?ARTICLE_HOVER_DASHBOARD:origin===QUIET_DASHBOARD&&canQuietDashboard?QUIET_DASHBOARD:origin==='testv2'&&canTestV2?'testv2':origin==='world-map'?'world-map':'containers')}>Terug</button></div>
 <article aria-labelledby="tracker-status-title" className="tracker-detail-status">
  <div className="tracker-detail-tools"><h3 id="tracker-status-title">Containerstatus</h3>{!current.archived&&<button type="button" disabled={etaRetryBusy||creatingContainer} onClick={()=>retryEta(current)}>{etaRetryBusy?'Bezig...':'ETA ophalen'}</button>}</div>
  <dl className="tracker-detail-facts">
   <div><dt>Verwachte aankomst</dt><dd>{formatTrackerDate(current.eta)}</dd></div>
   <div><dt>Geplande losdatum</dt><dd>{formatTrackerDate(current.unloading_date)}</dd></div>
   <div><dt>Rederij</dt><dd><CarrierBrand identity={identifyCarrier(current)}/></dd></div>
   <div><dt>{trackingReferenceLabel}</dt><dd>{current.bl_number||'—'}</dd></div>
  </dl>
  <EtaCheckStatus snapshot={current.tracking_snapshot} lastCheck={etaChecks[current.id]?.check} unavailable={etaChecks[current.id]?.unavailable}/>
  {voyageEstimate&&<div className="tracker-voyage-estimate"><strong>Indicatieve scheeps-ETA: {formatTrackerDate(voyageEstimate.eta)}</strong><p>{voyageEstimate.port}{voyageEstimate.voyage?' · voyage '+voyageEstimate.voyage:''} · {voyageEstimate.source}. Geen bevestigde container-ETA.</p>{voyageEstimate.match_type==='direction_change'&&<p><b>Ander voyage bij de loshaven:</b> ingevoerd {voyageEstimate.input_voyage}, vaarschema {voyageEstimate.voyage}. Controleer dit bij de expediteur.</p>}<small>Gecontroleerd: {formatTrackerTime(voyageEstimate.checked_at)}{Date.now()-Date.parse(voyageEstimate.checked_at)>=86400000?' · Opnieuw controleren':''}</small></div>}
  {etaRetryNotice?.id===current.id&&<p role="status">{etaRetryNotice.text}</p>}
  <div className="tracker-detail-checks">
   {[['released','Vrijgegeven'],['documents_emq','Documenten bij EMQ'],['unloading_planned','Lossen ingepland'],['cost_price_checked','Controle kostprijs']].map(([k,l])=><label className="check" key={k}><input type="checkbox" checked={!!current[k]} onChange={e=>act(update('containers',current.id,{[k]:e.target.checked}))}/>{l}</label>)}
  </div>
  <div className="tracker-detail-archive">{current.archived&&<span>Gearchiveerd</span>}{archiveButton(current,!current.archived)}<UnloadingTools key={current.id} db={db} container={current}/></div>
 </article>
 <article className="tracker-transport"><details key={current.id}><summary>Transportgegevens</summary><div style={{paddingTop:12}}>
 {current.tracking_snapshot&&<section className="tracker-detail-safecube" aria-label="Automatische containertracking">
  <h4>Automatische containertracking · {current.tracking_snapshot.source||'Safecube'}</h4>
  <dl className="tracker-detail-facts">{[['vessel','Laatst gemeld schip'],['pol','Vertrekhaven'],['pod','Bestemmingshaven'],['status','Trackingstatus']].map(([k,l])=><div key={k}><dt>{l}</dt><dd>{current.tracking_snapshot[k]||'—'}</dd></div>)}</dl>
 </section>}
 <div className="grid">{[['vessel','Bootnaam'],['bl_number',trackingReferenceLabel],['eta','ETA'],['etd','ETD'],['actual_arrival','Werkelijke aankomst'],['unloading_date','Geplande losdatum']].map(([k,l])=><label key={k}>{l}<input type={['eta','etd','actual_arrival','unloading_date'].includes(k)?'date':'text'} defaultValue={current[k]||''} maxLength={k==='bl_number'?100:undefined} key={current.id+k+(['eta','vessel'].includes(k)?String(current[k]):'')} onBlur={e=>{const v=k==='bl_number'?e.target.value.trim():e.target.value||null;if(v!==current[k])act(update('containers',current.id,{[k]:v}))}}/></label>)}</div><ContainerDetailField key={'cartons-'+current.id} kind="cartons" value={current.total_cartons} onSave={v=>saveDetailField(current.id,null,'total_cartons',v)}/>{current.vessel?.trim()&&<p style={{marginTop:10,fontSize:13}}>Schip opzoeken: <VesselFinderLink name={current.vessel}/></p>}<VoyageFields key={current.id} container={current} onSave={async patch=>{await update('containers',current.id,patch);await load()}}/><div style={{marginTop:14,padding:12,background:'var(--tracker-raised,#f4f8fb)',borderRadius:8}}><label style={{display:'block',fontWeight:700,marginBottom:6}}>Rederij voor containertracking</label><p style={{fontSize:12,color:'var(--tracker-inline-52697c,#52697c)',margin:'0 0 8px'}}>Kies de werkelijke rederij op de boeking of Bill of Lading. Deze keuze wordt meegestuurd bij het ophalen van de ETA.</p><select aria-label="Rederij kiezen" value={current.carrier_override||''} onChange={e=>act(update('containers',current.id,{carrier_override:e.target.value||null}))} style={{maxWidth:320}}><option value="">Automatisch voorstel{carrierHint(current.container_number)?' ('+CARRIERS[carrierHint(current.container_number)]+')':' (onbekend)'}</option>{Object.entries(carrierOptions(sealines)).map(([code,name])=><option key={code} value={code}>{name}</option>)}</select>{!current.archived&&<CarrierSuggestion number={current.container_number} list={sealines} loaded={sealinesLoaded} value={current.carrier_override} onUse={v=>act(update('containers',current.id,{carrier_override:v}))}/>}<div style={{marginTop:9,fontSize:13,display:'flex',alignItems:'center',gap:12,flexWrap:'wrap'}}>{chosenCarrier(current)?<CarrierTracking container={current}/>:<span style={{color:'var(--tracker-inline-52697c,#52697c)'}}>Geen rederij herkend. Kies er hierboven handmatig een.</span>}<CopyContainerNumber number={current.container_number}/><CopyVesselName name={current.vessel}/></div>{chosenCarrier(current)==='ONE'&&<p style={{fontSize:12,color:'var(--tracker-inline-52697c,#52697c)',margin:'9px 0 0'}}>Bij ONE kies je Container No. en zoek je op containernummer.</p>}</div><p style={{fontSize:13,color:'var(--tracker-inline-52697c,#52697c)'}}>Voor de dashboardvolgorde telt de geplande losdatum alleen mee als ‘Lossen ingepland’ is aangevinkt. Anders gebruiken we ETA.</p></div></details></article>
 <div className="tracker-unload-tools-title"><h3 id="tracker-losinstructies" tabIndex={unloadingTarget?-1:undefined}>Leveranciers en artikelen</h3><UnloadingProgress container={current}/></div><article className="tracker-transport"><details key={current.id}><summary>Leverancier toevoegen</summary><form style={{marginTop:12}} onSubmit={e=>{e.preventDefault();if(!supplier)return;act(insert('container_suppliers',{container_id:current.id,supplier_name:supplier}));setSupplier('');setSupplierQuery('')}}><label>Zoek leverancier<input placeholder="Typ enkele letters uit de naam of de leverancierscode" value={supplierQuery} onChange={e=>{setSupplierQuery(e.target.value);setSupplier('')}} /></label><label>Kies leverancier<select required value={supplier} onChange={e=>setSupplier(e.target.value)}><option value="">Selecteer een leverancier</option>{supplierMatches.map(x=><option key={x.supplier_code} value={x.supplier_name}>{x.supplier_name} ({x.supplier_code})</option>)}{supplier&&!supplierMatches.some(x=>x.supplier_name===supplier)&&<option value={supplier}>{supplier}</option>}</select></label><button disabled={!supplier}>Toevoegen</button></form></details></article>{current.container_suppliers.map(s=><article key={s.id}><div className="between tracker-detail-supplier-heading"><h3>{s.supplier_name}</h3>{isCambaySupplier(s.supplier_name)&&<ContainerDetailField kind="invoice" value={s.invoice_reference} onSave={v=>saveDetailField(current.id,s.id,'invoice_reference',v)}/>}<button type="button" className="secondary" disabled={deletingSupplier!==null||editingArticle!==null||savingArticle||deletingArticle!==null} style={{color:'var(--tracker-danger,#b42318)'}} onClick={()=>removeSupplier(s)}>{deletingSupplier===s.id?'Verwijderen...':'Verwijderen'}</button></div>{[['deposit_paid','Aanbetaald'],['fully_paid','Volledig betaald']].map(([k,l])=><label className="check" key={k}><input type="checkbox" checked={s[k]} onChange={e=>act(update('container_suppliers',s.id,{[k]:e.target.checked}))}/>{l}</label>)}{renderSupplierArticles(s)}{!desktop&&s.article_lines.length>0&&<div className="tracker-buyer-notes">{s.article_lines.map(i=><UnloadingNote key={i.id} line={i} save={saveNote}/>)}</div>}<div style={{marginTop:12}}><button type="button" className="secondary" disabled={addingArticle||savingArticle||editingArticle!==null||deletingArticle!==null} onClick={()=>toggleSupplierArticleForm(s.id)}>{addingForSupplier===s.id?"Invoerveld sluiten":"+ Artikel toevoegen"}</button></div>{addingForSupplier===s.id&&<div style={{marginTop:16,padding:16,borderRadius:10,background:'var(--tracker-raised,#f4f8fb)'}}><h4 style={{margin:'0 0 12px'}}>Nieuw artikel voor {s.supplier_name}</h4><form className="grid" onSubmit={e=>addArticleToSupplier(e,s.id)}><ArticleNumberField key={s.id} client={db} line={line} setLine={setLine} setError={setError} desktop={desktop} resetVersion={articleResetVersion} disabled={addingArticle}/><label>Ordernummer<input disabled={addingArticle} value={line.order_number} onChange={e=>setLine(v=>({...v,order_number:e.target.value}))}/></label><label>Omschrijving<input disabled={addingArticle} value={line.description} onChange={e=>setLine(v=>({...v,description:e.target.value}))} placeholder="Automatisch bij keuze artikel, ook aanpasbaar"/></label><label>Aantal<input disabled={addingArticle} required type="number" min="0" value={line.quantity} onChange={e=>setLine(v=>({...v,quantity:e.target.value}))}/></label><div style={{display:'flex',gap:8,alignItems:'end',flexWrap:'wrap'}}><button type="submit" disabled={addingArticle}>{addingArticle?'Opslaan...':'Artikel opslaan'}</button><button type="button" className="secondary" disabled={addingArticle} onClick={()=>toggleSupplierArticleForm(s.id)}>Annuleren</button></div></form></div>}</article>)}<ContainerDocuments key={current.id} containerId={current.id}/></>)}{!repSearchPage&&<footer className="tracker-footer">Container Tracker · Inkoop en logistiek</footer>}</div></div></div></main></DesktopBoat>}
createRoot(document.getElementById('root')).render(<App/>);
