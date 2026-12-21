import React, {useEffect, useRef, useState} from 'react';
import {Download} from 'lucide-react';
import './cambay-export.css';

export default function CambayExport({db}) {
 const [allowed, setAllowed]=useState(false);
 const [busy, setBusy]=useState(false);
 const [notice, setNotice]=useState('');
 const pending=useRef(false);
 useEffect(()=>{
  let active=true;
  db.rpc('can_export_cambay_orders').then(({data,error})=>{
   if(active&&!error)setAllowed(data===true);
  }).catch(()=>{});
  return ()=>{active=false;};
 },[db]);
 if(!allowed)return null;

 async function run(){
  if(pending.current)return;
  pending.current=true;
  setBusy(true);
  setNotice('');
  try{
   const {data,error}=await db.rpc('export_cambay_orders');
   if(error||!Array.isArray(data))throw error||new Error('Ongeldige export');
   if(!data.length){setNotice('Geen Cambay-artikelen onderweg.');return;}
   const {createCambayWorkbook,exportDate}=await import('./cambay-workbook.js');
   const now=new Date();
   const bytes=await createCambayWorkbook(data, now);
   const link=document.createElement('a');
   const url=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
   link.href=url;
   link.download='Cambay-orders-onderweg-'+exportDate(now)+'.xlsx';
   try{document.body.append(link);link.click();}
   finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),30_000);}
   const missing=data.filter(row=>!String(row.order_number??'').trim()).length;
   if(missing)setNotice('Controleer vóór verzending: '+missing+(missing===1?' regel heeft':' regels hebben')+' geen ordernummer.');
  }catch(e){
   setNotice(e?.code==='42501'?'Je hebt geen toegang tot de Cambay-export.':'De Cambay-export is niet gelukt. Probeer het opnieuw.');
  }finally{pending.current=false;setBusy(false);}
 }
 return <div className="tracker-cambay-tools">
  <button type="button" className="secondary tracker-cambay-export" disabled={busy} onClick={run}>
   <Download size={18} aria-hidden="true"/>{busy?'Export maken…':'Cambay exporteren (.xlsx)'}
  </button>
  {notice&&<p className="tracker-cambay-notice" role="status">{notice}</p>}
 </div>;
}
