import React,{useEffect,useMemo,useRef,useState} from 'react';
import { Globe2, LocateFixed, RefreshCw, Ship } from 'lucide-react';
import { createPortal } from 'react-dom';
import L from 'leaflet';
import { feature } from 'topojson-client';
import { geoEquirectangular, geoStream } from 'd3-geo';
import world from 'world-atlas/land-110m.json';
import 'leaflet/dist/leaflet.css';
import './world-map.css';
import {aisCacheKey,candidateSignature,autoRefreshAis as isMobileAis,isAisPosition as isPosition,mergeAisResults,readAisCache,writeAisCache} from './ais-cache.js';

// Split coastlines at the date line before drawing planar Leaflet polygons.
const polygons=[];
let polygon,ring;
geoStream(feature(world,world.objects.land),geoEquirectangular().scale(180/Math.PI).translate([0,0]).precision(0).stream({
  polygonStart(){polygon=[];},
  polygonEnd(){if(polygon.length)polygons.push(polygon);},
  lineStart(){ring=[];},
  lineEnd(){if(ring.length>2)polygon.push([...ring,ring[0]]);},
  point(x,y){ring.push([x,-y]);},
}));
const land={type:'MultiPolygon',coordinates:polygons};
// Overview includes both the Suez and Cape of Good Hope approaches.
const corridorBounds=L.latLngBounds([[-37,-12],[60,147]]);
const worldBounds=L.latLngBounds([[-90,-180],[90,180]]);
const day=24*60*60*1000;
const clock=new Intl.DateTimeFormat('nl-NL',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Amsterdam'});
const shipSvg='<svg xmlns="http://www.w3.org/2000/svg" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 12v4M12 2v3M5 19l-2-5 9-4 9 4-2 5M6 12V6a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6M2 21c1.7 0 2.4-1 3.5-1s2 1 3.5 1 2.4-1 3.5-1 2 1 3.5 1 2.4-1 3.5-1 2 1 3 1"/></svg>';
const reason={
  not_tracked:'Deze zending is nog niet opgehaald bij Safecube in de huidige periode.',
  not_sailing:'Safecube meldt dat de container niet (meer) aan boord is of niet meer onderweg is.',
  no_match:'Safecube gaf geen bevestigde gegevens voor deze container.',
  ambiguous_bl:'Dit BL bevat meerdere containers; de scheepspositie kan niet aan deze container worden gekoppeld.',
  credits_unknown:'Niet vast te stellen of deze zending al is opgehaald; geen aanvraag gedaan.',
  request_failed:'Positie kon niet worden opgehaald. Probeer het later opnieuw.',
  no_ais:'Safecube heeft geen AIS-positie voor deze zending.',
  cache_miss:'Nog geen opgeslagen positie. Klik op Posities vernieuwen om te zoeken.',
};
const isEligible=c=>!c.archived&&!c.actual_arrival&&c.tracking_snapshot?.status==='IN_TRANSIT';
const shipKey=(r,c,mmsiToImo)=>r.imo?'imo:'+r.imo:r.mmsi?(mmsiToImo.get(r.mmsi)||'mmsi:'+r.mmsi):'container:'+c.id;

export default function WorldMap({db,accountId,containers,loading,onDetails,compact=false,mobileToolbar}) {
  const candidates=useMemo(()=>containers.filter(isEligible),[containers]);
  const identity=JSON.stringify(candidates.map(c=>[c.id,candidateSignature(c)]).sort((a,b)=>a[0].localeCompare(b[0])));
  const hasCandidates=candidates.length>0;
  const cache=useRef({});
  const [response,setResponse]=useState(null),[busy,setBusy]=useState(false),[revision,setRevision]=useState(0);
  const [fetchMode,setFetchMode]=useState('cached_positions');
  const consumedRevision=useRef(0);
  const [autoRefresh]=useState(()=>isMobileAis(window.navigator));
  const results=response?.identity===identity?response.positions:null;
  const [selected,setSelected]=useState(null),[checked,setChecked]=useState(0);
  const mapNode=useRef(null),mapRef=useRef(null),markers=useRef(null);
  const markerByKey=useRef(new Map()), overview=useRef('corridor');
  const [wholeWorld,setWholeWorld]=useState(false);
  useEffect(()=>{
    let cancelled=false;
    const controller=new AbortController();
    const requested=JSON.parse(identity).map(([id])=>id);
    const cacheKey=aisCacheKey(accountId);
    let storage;try{storage=window.localStorage;}catch{}
    if(!requested.length){setResponse(null);setBusy(false);return;}
    const manual=revision!==consumedRevision.current;
    consumedRevision.current=revision;
    const mode=autoRefresh||manual?'refresh':'cached_positions';
    setBusy(true);setFetchMode(mode);
    if(autoRefresh){setResponse(null);setSelected(null);}
    // Desktop can render its own last measured point before the shared cache replies.
    const cacheMiss=Object.fromEntries(requested.map(id=>[id,{state:'cache_miss'}]));
    if(mode==='cached_positions'){
      const now=Date.now();
      const last=mergeAisResults(candidates,cacheMiss,{...cache.current,...readAisCache(storage,cacheKey)},now);
      setResponse({identity,positions:last.positions});setChecked(now);
    }
    async function refresh(){
      const records=mode==='cached_positions'?{...cacheMiss}:{};
      for(let i=0;i<requested.length&&!cancelled;i+=15){
        const chunk=requested.slice(i,i+15);
        try{
          const {data,error}=await db.functions.invoke('safecube-ais',{
            body:{containerIds:chunk,action:mode},signal:controller.signal
          });
          if([401,403].includes(error?.context?.status)){
            for(const id of chunk)records[id]={state:'access_denied'};
            continue;
          }
          if(error||!Array.isArray(data?.items)) throw new Error('AIS');
          for(const row of data.items) if(chunk.includes(row?.id)) records[row.id]=row;
        }catch{
          for(const id of chunk) records[id]={state:mode==='cached_positions'?'cache_miss':'request_failed'};
        }
      }
      if(!cancelled){
        const now=Date.now();
        const merged=mergeAisResults(candidates,records,{...cache.current,...readAisCache(storage,cacheKey)},now);
        cache.current=merged.cache;writeAisCache(storage,cacheKey,merged.cache);
        setResponse({identity,positions:merged.positions});setChecked(now);setBusy(false);
      }
    }
    refresh();
    return()=>{cancelled=true;controller.abort();};
  },[db,accountId,identity,revision,autoRefresh]);

  const ships=useMemo(()=>{
    const groups=new Map(), mmsiToImo=new Map();
    for(const c of candidates){
      const r=results?.[c.id];
      if(isPosition(r)&&r.imo&&r.mmsi) mmsiToImo.set(r.mmsi,'imo:'+r.imo);
    }
    for(const c of candidates){
      const r=results?.[c.id];
      if(!isPosition(r))continue;
      const key=shipKey(r,c,mmsiToImo),current=groups.get(key);
      const item={...r,key,name:r.vessel||c.tracking_snapshot?.vessel||c.vessel||'Schip onbekend'};
      if(current){
        item.containers=[...current.containers,c];
        const newer=Date.parse(r.observedAt)>Date.parse(current.observedAt);
        const fresher=r.observedAt===current.observedAt&&current.cached&&!r.cached;
        groups.set(key,newer||fresher?item:{...current,containers:item.containers});
      }else groups.set(key,{...item,containers:[c]});
    }
    return [...groups.values()].sort((a,b)=>a.name.localeCompare(b.name,'nl'));
  },[candidates,results]);
  const unavailable=results?candidates.filter(c=>!isPosition(results[c.id])):[];
  const old=ship=>ship.cached||checked-Date.parse(ship.observedAt)>=day;
  const fitOverview=(map,view)=>{
    map.fitBounds(view==='world'?worldBounds:corridorBounds,{animate:false,padding:[18,18]});
    overview.current=view;
  };
  const toggleOverview=()=>{
    const map=mapRef.current;
    if(!map)return;
    const next=!wholeWorld;
    fitOverview(map,next?'world':'corridor');
    setWholeWorld(next);
  };
  useEffect(()=>{
    const map=L.map(mapNode.current,{crs:L.CRS.EPSG4326,maxBounds:[[-90,-220],[90,220]],maxBoundsViscosity:1,
      minZoom:-1,maxZoom:8,zoomControl:false,zoomSnap:.1,zoomDelta:.8,scrollWheelZoom:false,attributionControl:false});
    mapRef.current=map;
    L.control.zoom({position:"topright"}).addTo(map);
    L.control.scale({imperial:false}).addTo(map);
    L.geoJSON(land,{interactive:false,style:{stroke:true,color:'var(--tracker-map-coast,#adbbc4)',weight:.8,fillColor:'var(--tracker-map-land,#dbe3e7)',fillOpacity:1}}).addTo(map);
    markers.current=L.layerGroup().addTo(map);
    map.on('dragstart zoomstart',()=>{overview.current=null;});
    fitOverview(map,'corridor');
    const observer=new ResizeObserver(()=>{
      const view=overview.current;
      map.invalidateSize({pan:false});
      if(view)fitOverview(map,view);
    });
    observer.observe(mapNode.current);
    return()=>{observer.disconnect();map.remove();mapRef.current=null;};
  },[]);
  useEffect(()=>{
    if(!markers.current)return;
    markers.current.clearLayers();
    markerByKey.current.clear();
    for(const ship of ships){
      const isOld=old(ship);
      const icon=L.divIcon({className:'tracker-ais-marker'+(isOld?' tracker-ais-marker-old':''),html:shipSvg,iconSize:[36,36],iconAnchor:[18,18],popupAnchor:[0,-19]});
      const popup=document.createElement('div'), label=document.createElement('strong');
      label.textContent=ship.name;
      const time=document.createElement('div');
      time.textContent='Laatste AIS-meting: '+clock.format(new Date(ship.observedAt));
      const cargo=document.createElement('div');
      cargo.textContent=ship.containers.map(c=>c.container_number).join(', ');
      popup.append(label,time,cargo);
      if(ship.cached){const note=document.createElement('div');note.textContent=autoRefresh?'Geen nieuwere positie beschikbaar':'Laatst opgeslagen positie';popup.append(note);}
      const marker=L.marker([ship.lat,ship.lng],{icon,title:ship.name}).addTo(markers.current);
      marker.getElement()?.setAttribute('aria-label','Schip: '+ship.name);
      marker.bindPopup(popup,{maxWidth:280}).on('click',()=>setSelected(ship.key));
      markerByKey.current.set(ship.key,marker);
    }
  },[ships,checked,autoRefresh]);
  const locate=key=>{
    setSelected(key);
    const marker=markerByKey.current.get(key),map=mapRef.current;
    if(marker&&map){overview.current=null;map.setView(marker.getLatLng(),Math.max(map.getZoom(),4),{animate:false});marker.openPopup();}
  };
  const refreshLabel=busy?(fetchMode==='cached_positions'?'Opgeslagen posities laden…':'Posities ophalen…'):'Posities vernieuwen';
  const refreshButton=<button type="button" className="secondary tracker-map-refresh" disabled={busy||loading||!hasCandidates}
    aria-label={refreshLabel} title={refreshLabel} onClick={()=>setRevision(n=>n+1)}>
    <RefreshCw size={16} aria-hidden="true"/>{compact?(busy?'Ophalen…':'Posities'):refreshLabel}</button>;
  const mapResults=<>
    <div aria-live="polite">
      {busy&&<p role="status">{fetchMode==='cached_positions'?'Opgeslagen posities laden…':'AIS-posities ophalen bij Safecube…'}</p>}
      {!busy&&!loading&&!hasCandidates&&<p className="tracker-map-empty">Geen containers met de trackingstatus ‘Onderweg’. Haal bij Details eerst de ETA en trackingstatus op.</p>}
      {!busy&&hasCandidates&&results&&!ships.length&&<p className="tracker-map-empty">Er zijn op dit moment geen bevestigde scheepsposities beschikbaar.</p>}
    </div>
    {!!ships.length&&<div className="tracker-map-results">
      <h2>Schepen op de kaart</h2>
      <ul>{ships.map(ship=><li key={ship.key} className={selected===ship.key?'tracker-map-selected':''}>
        <button type="button" className="tracker-map-ship secondary" aria-label={ship.name+' tonen op kaart'} onClick={()=>locate(ship.key)}>
          <span className={old(ship)?'tracker-map-ship-old':''}><Ship size={19} aria-hidden="true"/></span>
          <div><strong>{ship.name}</strong><small>Laatste AIS-meting: {clock.format(new Date(ship.observedAt))}{ship.cached?(autoRefresh?' · Geen nieuwere positie beschikbaar':' · Laatst opgeslagen positie'):old(ship)?' · Verouderd':''}</small></div>
        </button>
        <div className="tracker-map-container-list">{ship.containers.map(c=><button type="button" className="secondary" key={c.id}
          aria-label={'Details '+c.container_number} onClick={()=>onDetails(c.id)}>{c.container_number}</button>)}</div>
      </li>)}</ul>
    </div>}
    {!!unavailable.length&&<div className="tracker-map-results">
      <h2>Zonder positie op de kaart</h2>
      <ul>{unavailable.map(c=><li key={c.id} className="tracker-map-missing">
        <div><strong>{c.container_number}</strong>{(c.tracking_snapshot?.vessel||c.vessel)&&<span> · {c.tracking_snapshot?.vessel||c.vessel}</span>}
          <p>{reason[results[c.id]?.state]||'Geen bevestigde scheepspositie.'}</p></div>
        <button type="button" className="secondary tracker-open-details" onClick={()=>onDetails(c.id)} aria-label={'Details '+c.container_number}>Details</button>
      </li>)}</ul>
    </div>}
  </>;
  return <section className={compact?"tracker-map-page":"tracker-map-page tracker-map-page-desktop"} aria-labelledby="world-title">
    {compact
      ? <><h1 id="world-title" className="tracker-map-sr-title">Wereldkaart</h1>{mobileToolbar&&createPortal(refreshButton,mobileToolbar)}</>
      : <div className="tracker-map-heading"><h1 id="world-title">Wereldkaart</h1>{refreshButton}</div>}
    <div className="tracker-map-frame">
      <div className="tracker-map-canvas" ref={mapNode} role="region" aria-label="Wereldkaart met AIS-scheepsposities"/>
      <button type="button" className="secondary tracker-map-reset" onClick={toggleOverview}>
        {wholeWorld?<LocateFixed size={15} aria-hidden="true"/>:<Globe2 size={15} aria-hidden="true"/>}
        {wholeWorld?'Europa–Azië':'Hele wereld'}
      </button>
    </div>
    <div className="tracker-map-meta">
      <span><i/> AIS-meting van minder dan 24 uur oud</span><span className="tracker-map-meta-old"><i/> 24 uur of ouder, of laatst bewaarde positie</span>
      <span>Posities: Safecube AIS · Kaart: Natural Earth · Tijd: Nederland</span>
    </div>
    {compact?mapResults:<details className="tracker-map-desktop-positions">
      <summary>Scheepsposities <span>{ships.length} op kaart · {unavailable.length} zonder positie</span></summary>
      <div className="tracker-map-panel">{mapResults}</div>
    </details>}
  </section>;
}
