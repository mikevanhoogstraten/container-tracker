import React,{useEffect,useRef,useState} from 'react';

export default function DeleteContainerDialog({container,onRemove,onCancel,onDocuments}){
 const dialog=useRef(null),locked=useRef(false);
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{
  const el=dialog.current;
  if(el&&!el.open)el.showModal();
  return()=>{if(el?.open)el.close()};
 },[]);
 async function confirm(e){
  e.preventDefault();if(locked.current)return;
  locked.current=true;setBusy(true);setError('');
  try{await onRemove(container);}
  catch(err){setError(err.message||'Verwijderen mislukt.');}
  finally{locked.current=false;setBusy(false);}
 }
 return <dialog ref={dialog} className="tracker-delete-dialog" aria-labelledby="tracker-delete-title" aria-describedby="tracker-delete-warning"
   onCancel={e=>{e.preventDefault();if(!locked.current)onCancel();}}>
  <form onSubmit={confirm}>
   <h2 id="tracker-delete-title">Container {container.container_number} verwijderen?</h2>
   <div id="tracker-delete-warning">
    <p>Dit is definitief. Ook de gekoppelde leveranciers, artikelen en losinstructies worden verwijderd. De leveranciers- en artikelcatalogus blijven intact.</p>
    <p>Wil je de gegevens bewaren? Kies dan <strong>Archiveren</strong>.</p>
   </div>
   {error&&<p className="error" role="alert">{error}</p>}
   <div className="tracker-delete-actions">
    {error.startsWith('Deze container heeft nog documenten.')&&<button type="button" className="secondary" onClick={()=>onDocuments(container.id)}>Naar Details</button>}
    <button type="button" className="secondary" autoFocus disabled={busy} onClick={onCancel}>Annuleren</button>
    <button type="submit" className="tracker-delete-confirm" disabled={busy}>{busy?'Verwijderen…':'Definitief verwijderen'}</button>
   </div>
  </form>
 </dialog>;
}
