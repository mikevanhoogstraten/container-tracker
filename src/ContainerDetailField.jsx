import React,{useId,useState} from 'react';
import {maxInvoiceReferenceLength,parseCartonTotal} from './container-detail-fields.js';

export default function ContainerDetailField({kind,value,onSave}) {
  const id=useId();
  const carton=kind==='cartons';
  const label=carton?'Totaal aantal dozen':'Invoice referentie';
  const [draft,setDraft]=useState(null), [busy,setBusy]=useState(false), [feedback,setFeedback]=useState(null);
  const shown=draft??String(value??'');
  return <form className={'tracker-detail-extra-field'+(!carton?' tracker-detail-invoice-field':'')} onSubmit={async e=>{
    e.preventDefault();
    if(busy||draft===null)return;
    try {
      const converted=carton?parseCartonTotal(shown):shown.trim()||null;
      setBusy(true);
      await onSave(converted);
      setDraft(null);
      setFeedback({text:label+' opgeslagen.'});
    } catch (error) {
      setFeedback({text:error?.message||'Opslaan mislukt. Probeer het opnieuw.',error:true});
    } finally {setBusy(false)}
  }}>
    <div>
      <label htmlFor={id}>{label}</label>
      <input id={id} type="text" inputMode={carton?'numeric':undefined}
        maxLength={carton?undefined:maxInvoiceReferenceLength} aria-describedby={carton?id+'-help':undefined}
        value={shown} disabled={busy} onChange={e=>{setDraft(e.target.value);setFeedback(null)}} />
      {carton&&<small id={id+'-help'}>Aantal dozen in deze container, niet het aantal stuks.</small>}
    </div>
    <button className="secondary" type="submit" disabled={busy||draft===null||draft===String(value??'')} aria-label={label+' opslaan'}>{busy?'Opslaan…':'Opslaan'}</button>
    {feedback&&<p role={feedback.error?'alert':'status'} className={feedback.error?'error':undefined}>{feedback.text}</p>}
  </form>;
}
