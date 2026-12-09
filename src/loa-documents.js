export const LOA_BUCKET='tracker-loa';
export const LOA_TEMPLATE='template/algemeen.docx';
export const LOA_MAX_BYTES=15*1024*1024;
const types={pdf:'application/pdf',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'};
export function loaFile(file,template=false){
 if(!file?.size)throw new Error('Kies een bestand.');
 if(file.size>LOA_MAX_BYTES)throw new Error('Het bestand mag maximaal 15 MB zijn.');
 const ext=file.name.split('.').pop().toLowerCase();
 if(!Object.hasOwn(types,ext)||(template&&ext!=='docx'))throw new Error(template?'Kies een bewerkbaar Word-bestand (.docx).':'Kies een PDF- of Word-bestand (.docx).');
 const name=file.name.replace(/[\x00-\x1f\x7f/\\]/g,'_').trim();
 if(name.length>180)throw new Error('De bestandsnaam mag maximaal 180 tekens bevatten.');
 return {extension:ext,name,contentType:types[ext]};
}
const nl=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit'});
const day=86400000;
export const loaToday=(now=new Date())=>nl.format(now);
export function formatLoaDate(value){return value.split('-').reverse().join('-');}
export function loaStatus(expires,today=loaToday()){
 const days=(Date.parse(expires)-Date.parse(today))/day;
 return days<0?'expired':days<=30?'soon':'current';
}
export function sortLoas(rows,today=loaToday()){
 return [...rows].sort((a,b)=>{
  const expiredA=a.expires_on<today,expiredB=b.expires_on<today;
  if(expiredA!==expiredB)return expiredA?1:-1;
  return (expiredA?b.expires_on.localeCompare(a.expires_on):a.expires_on.localeCompare(b.expires_on))
    ||a.carrier.localeCompare(b.carrier,'nl')||a.id.localeCompare(b.id);
 });
}
