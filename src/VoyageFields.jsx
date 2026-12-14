import React,{useEffect,useState} from 'react';

const normalize=value=>String(value??'').trim().toUpperCase();
const sameShip=(a,b)=>normalize(a).replace(/\s+/g,' ')===normalize(b).replace(/\s+/g,' ');
export function currentVoyageSchedule(c){
 const result=c.schedule_eta;
 if(!result||c.actual_arrival||result.source!=='Tracking One · vaarschema'||!result.eta)return null;
 const vessel=c.vessel||c.tracking_snapshot?.vessel;
 const port=c.discharge_port_code||c.tracking_snapshot?.pod_code;
 const carrier=c.carrier_override?.startsWith('SCAC:')?c.carrier_override.slice(5):
   ({MSC:'MSCU',MAERSK:'MAEU',CMACGM:'CMDU',HAPAG:'HLCU',OOCL:'OOLU',COSCO:'COSU',EVERGREEN:'EGLV',ONE:'ONEY',YANGMING:'YMLU',HMM:'HDMU',ZIM:'ZIMU',PIL:'PCIU',WANHAI:'WHLC'})[c.carrier_override]||c.tracking_snapshot?.carrier_code;
 const oneShip=normalize(vessel).startsWith('ONE ')&&normalize(result.carrier_code)==='ONEY';
 const recordedTrip=Object.hasOwn(result,'input_voyage')?result.input_voyage:result.voyage;
 const selectedPort=port||(result.match_type==='unique_port_call'||Object.hasOwn(result,'promoted')?'NLRTM':'');
 return sameShip(vessel,result.vessel)&&normalize(c.voyage_number)===normalize(recordedTrip)
   &&normalize(selectedPort)===normalize(result.port_code)&&(oneShip||normalize(carrier)===normalize(result.carrier_code))?result:null;
}

export function VoyageFields({container,onSave}){
 const [voyage,setVoyage]=useState(container.voyage_number||'');
 const [port,setPort]=useState(container.discharge_port_code||'');
 const [saved,setSaved]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const dirty=normalize(voyage)!==normalize(container.voyage_number)||normalize(port)!==normalize(container.discharge_port_code);
 useEffect(()=>{setVoyage(container.voyage_number||'');setPort(container.discharge_port_code||'');},[container.voyage_number,container.discharge_port_code]);
 async function submit(e){
  e.preventDefault();if(!dirty||busy)return;
  const voy=normalize(voyage),code=normalize(port);
  setError('');setSaved('');
  if(voy&&!/^[A-Z0-9][A-Z0-9./_-]{0,39}$/.test(voy)){setError('Controleer het voyagenummer. Gebruik letters, cijfers of / . _ -.');return}
  if(code&&!/^[A-Z]{2}[A-Z2-9]{3}$/.test(code)){setError('Vul de vijf tekens van de loshavencode in, bijvoorbeeld NLRTM.');return}
  setBusy(true);
  try{await onSave({voyage_number:voy||null,discharge_port_code:code||null});setSaved('Voyagegegevens opgeslagen.')}
  catch{setError('Voyagegegevens niet opgeslagen. Probeer het opnieuw.')}
  finally{setBusy(false)}
 }
 return <form onSubmit={submit} aria-labelledby="voyage-fields-title" className="tracker-voyage-fields">
   <h4 id="voyage-fields-title">Schip en voyage voor ETA</h4>
   <div className="grid">
    <label>Voyagenummer<input type="text" maxLength={40} autoCapitalize="characters" autoCorrect="off" spellCheck={false} value={voyage} onChange={e=>{setVoyage(e.target.value);setSaved('')}} placeholder="bijv. 0164W" disabled={busy}/></label>
    <label>Loshavencode (UN/LOCODE)<input type="text" maxLength={5} autoCapitalize="characters" autoCorrect="off" spellCheck={false} value={port} onChange={e=>{setPort(e.target.value);setSaved('')}} placeholder={container.tracking_snapshot?.pod_code||'bijv. NLRTM'} disabled={busy}/></label>
   </div>
   <p className="tracker-voyage-help">Je kunt de voyagegegevens alvast opslaan. Automatisch zoeken in het vaarschema is nog niet aangesloten.</p>
   <div className="tracker-unload-actions"><button type="submit" className="secondary" disabled={!dirty||busy}>{busy?'Opslaan…':'Voyagegegevens opslaan'}</button>{saved&&<span role="status">{saved}</span>}{error&&<span role="alert">{error}</span>}</div>
 </form>;
}
