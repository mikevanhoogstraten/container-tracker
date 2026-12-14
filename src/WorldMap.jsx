import React,{useEffect,useMemo,useRef,useState} from 'react';
import { Globe2, LocateFixed, RefreshCw, Ship } from 'lucide-react';
import { createPortal } from 'react-dom';
import L from 'leaflet';
import { feature, mesh } from 'topojson-client';
import { geoEquirectangular, geoStream } from 'd3-geo';
import world from 'world-atlas/countries-110m.json';
import {currentVoyageSchedule} from './VoyageFields.jsx';
import {aisLoadPlan} from './map-selection.js';
import {acceptsRoute,routeSegments} from './vessel-route.js';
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
const borders=mesh(world,world.objects.countries,(a,b)=>a!==b);
// Overview includes both the Suez and Cape of Good Hope approaches.
const corridorBounds=L.latLngBounds([[-37,-12],[60,147]]);
const worldBounds=L.latLngBounds([[-90,-180],[90,180]]);
const day=24*60*60*1000;
const clock=new Intl.DateTimeFormat('nl-NL',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Amsterdam'});
const hasCourse=course=>Number.isFinite(course)&&course>=0&&course<360;
function arrowSvg(course){
 const known=hasCourse(course);
 // A hollow upright pointer denotes position only; never infer a heading.
 const style=known?' style="transform:rotate('+course+'deg)"':'';
 return '<svg class="tracker-map-arrow'+(known?'':' tracker-map-arrow-unknown')+'" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"'+style+'><path fill="'+(known?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" d="M12 2l8 19-8-4-8 4z"/></svg>';
}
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

export default function WorldMap({db,accountId,containers,loading,onDetails,compact=false,mobileToolbar,desktopToolbar,focusRequest}) {
  const candidates=useMemo(()=>containers.filter(isEligible),[containers]);
  const identity=JSON.stringify(candidates.map(c=>[c.id,candidateSignature(c)]).sort((a,b)=>a[0].localeCompare(b[0])));
  const hasCandidates=candidates.length>0;
  const cache=useRef({});
  const [response,setResponse]=useState(null),[busy,setBusy]=useState(false),[revision,setRevision]=useState(0);
  const [fetchMode,setFetchMode]=useState('cached_positions');
  const consumedRevision=useRef(0),consumedFocus=useRef(null);
  const [autoRefresh]=useState(()=>isMobileAis(window.navigator));
  const results=response?.identity===identity?response.positions:null;
  const [selected,setSelected]=useState(null),[checked,setChecked]=useState(0);
  const mapNode=useRef(null),mapRef=useRef(null),markers=useRef(null),routeLayer=useRef(null);
  const routeRequests=useRef(new Map()),[routeData,setRouteData]=useState(null);
  const markerByKey=useRef(new Map()), overview=useRef('corridor');
  const [wholeWorld,setWholeWorld]=useState(false);
  const [query,setQuery]=useState('');
  const focusedMarker=useRef(null);
  useEffect(()=>{
    let cancelled=false;
    const controller=new AbortController();
    const requested=JSON.parse(identity).map(([id])=>id);
    const cacheKey=aisCacheKey(accountId);
    let storage;try{storage=window.localStorage;}catch{}
    const manual=revision!==consumedRevision.current;
    const focusNew=Boolean(focusRequest&&focusRequest.token!==consumedFocus.current&&!loading);
    if(!requested.length){setResponse(null);setBusy(false);return;}
    consumedRevision.current=revision;
    const plan=aisLoadPlan(requested,{selectedId:focusRequest?.id,focusNew,manual,autoRefresh});
    const mode=plan.some(p=>p.mode==='refresh')?'refresh':'cached_positions';
    setBusy(true);setFetchMode(mode);
    const cacheMiss=Object.fromEntries(requested.map(id=>[id,{state:'cache_miss'}]));
    if(plan[0].mode==='cached_positions'){
      const now=Date.now();
      const last=mergeAisResults(candidates,cacheMiss,{...cache.current,...readAisCache(storage,cacheKey)},now);
      setResponse({identity,positions:last.positions});setChecked(now);
    }
    function commit(records){
      if(cancelled)return;
      const now=Date.now();
      const merged=mergeAisResults(candidates,records,{...cache.current,...readAisCache(storage,cacheKey)},now);
      cache.current=merged.cache;writeAisCache(storage,cacheKey,merged.cache);
      setResponse({identity,positions:merged.positions});setChecked(now);
    }
    async function refresh(){
      const records={...cacheMiss};
      for(const step of plan){
       if(cancelled)break;
       if(focusNew&&step.mode==='refresh'&&!manual) consumedFocus.current=focusRequest.token;
       for(let i=0;i<step.ids.length&&!cancelled;i+=15){
        const chunk=step.ids.slice(i,i+15);
        try{
          const {data,error}=await db.functions.invoke('safecube-ais',{
            body:{containerIds:chunk,action:step.mode},signal:controller.signal
          });
          if([401,403].includes(error?.context?.status)){
            for(const id of chunk)records[id]={state:'access_denied'};
            continue;
          }
          if(error||!Array.isArray(data?.items)) throw new Error('AIS');
          for(const row of data.items) if(chunk.includes(row?.id)) records[row.id]=row;
        }catch{
          for(const id of chunk) records[id]={state:step.mode==='cached_positions'?'cache_miss':'request_failed'};
        }
       }
       commit(records);
      }
      if(!cancelled)setBusy(false);
    }
    refresh();
    return()=>{cancelled=true;controller.abort();};
  },[db,accountId,identity,revision,autoRefresh,focusRequest?.token,focusRequest?loading:false]);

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
    L.control.zoom({position:"bottomright"}).addTo(map);
    L.control.scale({imperial:false}).addTo(map);
    L.geoJSON(land,{interactive:false,style:{stroke:true,color:'var(--tracker-map-coast,#adbbc4)',weight:.8,fillColor:'var(--tracker-map-land,#dbe3e7)',fillOpacity:1}}).addTo(map);
    L.geoJSON(borders,{interactive:false,style:{color:"#5b5e78",weight:.55,opacity:.58}}).addTo(map);
    routeLayer.current=L.layerGroup().addTo(map);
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
      const icon=L.divIcon({className:'tracker-ais-marker'+(isOld?' tracker-ais-marker-old':''),html:arrowSvg(ship.course),iconSize:[36,36],iconAnchor:[18,18],popupAnchor:[0,-19]});
      const popup=document.createElement('div'), label=document.createElement('strong');
      label.textContent=ship.name;
      const time=document.createElement('div');
      time.textContent='Laatste AIS-meting: '+clock.format(new Date(ship.observedAt))+' · '+(ship.provider||'Safecube');
      const cargo=document.createElement('div');
      cargo.textContent=ship.containers.map(c=>c.container_number).join(', ');
      popup.append(label,time,cargo);
      if(ship.cached){const note=document.createElement('div');note.textContent=autoRefresh?'Geen nieuwere positie beschikbaar':'Laatst opgeslagen positie';popup.append(note);}
      const labelText='Schip: '+ship.name+(hasCourse(ship.course)?'':' · koers onbekend');
      const marker=L.marker([ship.lat,ship.lng],{icon,title:labelText}).addTo(markers.current);
      marker.getElement()?.setAttribute('aria-label',labelText);
      marker.bindPopup(popup,{maxWidth:280}).on('click',()=>setSelected(ship.key));
      markerByKey.current.set(ship.key,marker);
    }
  },[ships,checked,autoRefresh]);
  const locate=key=>{
    setSelected(key);
    const marker=markerByKey.current.get(key),map=mapRef.current;
    if(marker&&map){overview.current=null;map.setView(marker.getLatLng(),Math.max(map.getZoom(),4),{animate:false});if(compact)marker.openPopup();}
  };
  const requestedContainer=focusRequest&&containers.find(c=>c.id===focusRequest.id);
  const requestedShip=focusRequest&&ships.find(ship=>ship.containers.some(c=>c.id===focusRequest.id));
  const selectedShip=ships.find(ship=>ship.key===selected)||(!selected&&requestedShip)||null;
  const routeId=selectedShip?.containers.find(c=>c.id===focusRequest?.id)?.id||selectedShip?.containers[0]?.id;
  const routeKey=selectedShip&&routeId?JSON.stringify([selectedShip.key,routeId,selectedShip.name,accountId]):null;
  useEffect(()=>{
    if(!routeKey||!routeId)return;
    let live=true;
    const cache=routeRequests.current;
    let entry=cache.get(routeKey);
    if(!entry||entry.expires<=Date.now()){
      const promise=Promise.resolve().then(()=>db.functions.invoke('safecube-ais',{
        body:{action:'vessel_route',containerIds:[routeId]}
      })).then(({data,error})=>error?{state:'unavailable'}:data||{state:'unavailable'}).catch(()=>({state:'unavailable'}));
      entry={promise,expires:Date.now()+10*60000};
      if(cache.size>=20)cache.delete(cache.keys().next().value);
      cache.set(routeKey,entry);
      promise.then(result=>{if(result.state==='unavailable')entry.expires=Math.min(entry.expires,Date.now()+30000);});
    }
    entry.promise.then(result=>{if(live)setRouteData({key:routeKey,result});});
    return()=>{live=false;};
  },[db,routeKey,routeId]);
  const routeResult=routeData?.key===routeKey?routeData.result:null;
  const route=acceptsRoute(routeResult?.route,selectedShip)?routeResult.route:null;
  const segments=useMemo(()=>routeSegments(route?.points||[]),[route]);
  const focusedRouteRef=useRef(null);
  useEffect(()=>{
    const layer=routeLayer.current,map=mapRef.current;
    if(!layer||!map)return;
    layer.clearLayers();
    if(!segments.length)return;
    const line=L.polyline(segments,{color:'#b4befe',weight:3,opacity:.88,interactive:false,roundCap:true,className:'tracker-vessel-route-line'}).addTo(layer);
    const bounds=line.getBounds();
    if(focusedRouteRef.current!==routeKey&&bounds.isValid()&&bounds.getEast()-bounds.getWest()<180){
      focusedRouteRef.current=routeKey;
      const marker=markerByKey.current.get(selectedShip?.key);
      if(marker&&Math.abs(marker.getLatLng().lng-bounds.getCenter().lng)<90)bounds.extend(marker.getLatLng());
      map.fitBounds(bounds,{animate:false,padding:[32,36],maxZoom:5});
    }
  },[routeKey,segments,selectedShip?.key]);
  useEffect(()=>{
    for(const [key,marker] of markerByKey.current) marker.getElement()?.classList.toggle('selected',key===selectedShip?.key);
  },[selectedShip?.key,ships,checked,autoRefresh]);
  useEffect(()=>{
    if(!requestedShip||!focusRequest)return;
    const key=[focusRequest.token,requestedShip.lat,requestedShip.lng].join(':');
    if(focusedMarker.current===key)return;
    focusedMarker.current=key;
    locate(requestedShip.key);
  },[requestedShip,focusRequest?.token]);
  const find=query.trim().toLocaleLowerCase('nl');
  const matches=(...parts)=>!find||parts.some(x=>x&&String(x).toLocaleLowerCase('nl').includes(find));
  const visibleShips=ships.filter(ship=>matches(ship.name,...ship.containers.map(c=>c.container_number)));
  const visibleUnavailable=unavailable.filter(c=>matches(c.container_number,c.tracking_snapshot?.vessel||c.vessel));
  const shipEta=selectedShip&&[...new Set(selectedShip.containers.map(currentVoyageSchedule)
    .filter(x=>x?.source==='Tracking One · vaarschema'&&x?.port_code==='NLRTM'&&(!selectedShip.imo||String(x.imo)===String(selectedShip.imo)))
    .map(x=>x.datetime&&Number.isFinite(Date.parse(x.datetime))?clock.format(new Date(x.datetime)):x.eta))];
  const refreshLabel=busy?(fetchMode==='cached_positions'?'Opgeslagen posities laden…':'Posities ophalen…'):'Posities vernieuwen';
  const refreshButton=<button type="button" className="secondary tracker-map-refresh" disabled={busy||loading||!hasCandidates}
    aria-label={refreshLabel} title={refreshLabel} onClick={()=>setRevision(n=>n+1)}>
    <RefreshCw size={16} aria-hidden="true"/>{compact?(busy?'Ophalen…':'Posities'):refreshLabel}</button>;
  const mapResults=<>
    <div aria-live="polite">
      {busy&&<p role="status">{fetchMode==='cached_positions'?'Opgeslagen posities laden…':'AIS-posities ophalen…'}</p>}
      {!busy&&!loading&&!hasCandidates&&<p className="tracker-map-empty">Geen containers met de trackingstatus ‘Onderweg’. Haal bij Details eerst de ETA en trackingstatus op.</p>}
      {!busy&&hasCandidates&&results&&!ships.length&&<p className="tracker-map-empty">Er zijn op dit moment geen bevestigde scheepsposities beschikbaar.</p>}
    </div>
    {!!visibleShips.length&&<div className="tracker-map-results">
      <h2>Schepen op de kaart</h2>
      <ul>{visibleShips.map(ship=><li key={ship.key} className={selected===ship.key?'tracker-map-selected':''}>
        <button type="button" className="tracker-map-ship secondary" aria-label={ship.name+' tonen op kaart'} onClick={()=>locate(ship.key)}>
          <span className={old(ship)?'tracker-map-ship-old':''}><Ship size={19} aria-hidden="true"/></span>
          <div><strong>{ship.name}</strong><small>Laatste AIS-meting: {clock.format(new Date(ship.observedAt))}{ship.cached?(autoRefresh?' · Geen nieuwere positie beschikbaar':' · Laatst opgeslagen positie'):old(ship)?' · Verouderd':''}</small></div>
        </button>
        <div className="tracker-map-container-list">{ship.containers.map(c=><button type="button" className="secondary" key={c.id}
          aria-label={'Details '+c.container_number} onClick={()=>onDetails(c.id)}>{c.container_number}</button>)}</div>
      </li>)}</ul>
    </div>}
    {!!visibleUnavailable.length&&<div className="tracker-map-results">
      <h2>Zonder positie op de kaart</h2>
      <ul>{visibleUnavailable.map(c=><li key={c.id} className="tracker-map-missing">
        <div><strong>{c.container_number}</strong>{(c.tracking_snapshot?.vessel||c.vessel)&&<span> · {c.tracking_snapshot?.vessel||c.vessel}</span>}
          <p>{reason[results[c.id]?.state]||'Geen bevestigde scheepspositie.'}</p></div>
        <button type="button" className="secondary tracker-open-details" onClick={()=>onDetails(c.id)} aria-label={'Details '+c.container_number}>Details</button>
      </li>)}</ul>
    </div>}
  </>;
  return <section className={compact?"tracker-map-page":"tracker-map-page tracker-map-page-desktop"} aria-labelledby="world-title">
    {compact&&<h1 id="world-title" className="tracker-map-sr-title">Wereldkaart</h1>}
    {(compact?mobileToolbar:desktopToolbar)&&createPortal(refreshButton,compact?mobileToolbar:desktopToolbar)}
    <div className="tracker-map-layout">
     <div className="tracker-map-frame">
      <div className="tracker-map-canvas" ref={mapNode} role="region" aria-label="Wereldkaart met AIS-scheepsposities"/>
      <button type="button" className="secondary tracker-map-reset" onClick={toggleOverview}>
        {wholeWorld?<LocateFixed size={15} aria-hidden="true"/>:<Globe2 size={15} aria-hidden="true"/>}
        {wholeWorld?'Europa–Azië':'Hele wereld'}
      </button>
      <div className="tracker-map-meta">
       <span><i/> Recente positie</span><span className="tracker-map-meta-old"><i/> Verouderde of opgeslagen positie</span>
      </div>
      <small className="tracker-map-attribution">AIS: Tracking One / Safecube · Natural Earth</small>
      {segments.length>0&&<div className="tracker-route-legend">Afgelegde route · AIS</div>}
     </div>
     <aside className="tracker-map-side" aria-label="Schepen en positiegegevens">
      <h2>Schepen</h2>
      <label className="tracker-map-search"><span className="tracker-map-sr-title">Zoek schip of container</span><input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Zoek schip of container"/></label>
      <div className="tracker-map-side-scroll">
       {find&&!visibleShips.length&&!visibleUnavailable.length&&!busy&&<p>Geen schip of container gevonden.</p>}
       {mapResults}
      </div>
      {(selectedShip||requestedContainer)&&<div className="tracker-map-vessel-detail" aria-live="polite">
       <h3>{selectedShip?.name||requestedContainer?.tracking_snapshot?.vessel||requestedContainer?.vessel||requestedContainer?.container_number}</h3>
       {selectedShip?<dl><div><dt>Laatste AIS-meting</dt><dd>{clock.format(new Date(selectedShip.observedAt))}</dd></div><div><dt>AIS-bron</dt><dd>{selectedShip.provider||'Safecube'}</dd></div>
        <div><dt>Scheeps-ETA Rotterdam</dt><dd>{shipEta.length===1?shipEta[0]:'Niet bevestigd'}</dd></div></dl>:
        <p>{busy?'Positie van dit schip ophalen…':!isEligible(requestedContainer)?'Geen bevestigde positie: deze zending staat niet als onderweg geregistreerd.':reason[results?.[requestedContainer.id]?.state]||'Geen bevestigde scheepspositie beschikbaar.'}</p>}
       {selectedShip&&<small>{old(selectedShip)?'Laatst bekende positie · ':''}Scheeps-ETA is geen bevestiging van containeraankomst.</small>}
       {selectedShip&&<p className="tracker-route-detail" role="status">{!routeResult?'Vaarroute ophalen…':segments.length>0?
        (route.partial?'Deels beschikbaar: ':'')+'Afgelegde route · '+clock.format(new Date(route.points[0].at))+' tot '+clock.format(new Date(route.points.at(-1).at)):
        routeResult.state==='unavailable'?'Vaarroute tijdelijk niet beschikbaar.':'Onvoldoende gemeten punten voor een vaarroute.'}</p>}
      </div>}
     </aside>
    </div>
  </section>;
}
