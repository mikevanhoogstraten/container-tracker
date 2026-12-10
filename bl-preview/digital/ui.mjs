import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import {readBL, validContainer} from './parser.mjs';
import {inspectKnownLayout} from './known-layout.mjs';
import {readTotals} from './totals.mjs';
import {inspectColumnsLayout} from './columns-layout.mjs';
import {inspectMoreLayouts} from './more-layouts.mjs';
GlobalWorkerOptions.workerSrc=URL.createObjectURL(new Blob([Uint8Array.from(atob(WORKER_B64),c=>c.charCodeAt(0))],{type:'text/javascript'}));
const $=s=>document.querySelector(s), form=$('#drafts'), status=$('#status'), file=$('#file'), save=$('#save'), completed=$('#completed');
const fields={bl:'B/L-nummer (controleer of het een Master B/L is)',booking:'Boekingsnummer',vessel:'Schip',voyage:'Reisnummer',pol:'Laadhaven',pod:'Loshaven'};
function show(t){status.textContent=t}
function el(tag,txt){const el=document.createElement(tag);if(txt)el.textContent=txt;return el}
function field(name,title,value,required=false){
 const l=el('label',title), i=el('input');i.name=name;i.value=value;i.required=required;i.autocomplete='off';i.spellcheck=false;i.maxLength=name==='number'?11:100;l.append(i);return l;
}
function numberField(name,title,value,step){
 const label=field(name,title,value); const input=label.querySelector('input'); input.type='number'; input.min='0'; input.step=step; input.inputMode=step==='1'?'numeric':'decimal'; return label;
}
const nlNumber=new Intl.NumberFormat('nl-NL',{maximumFractionDigits:3});
function render(result, totals={}, unspecifiedWeight=false){
 const nums=result.containers.length?result.containers:[{number:'',valid:true}];
 if(nums.length>50)throw new Error('Te veel mogelijke containers (maximaal 50 per proef).');
 nums.forEach(({number,valid},idx)=>{
  const box=el('fieldset');box.append(el('legend','Concept '+(idx+1))); const grid=el('div');grid.className='fields';
  const num=field('number','Containernummer',number,true);grid.append(num);
  if(!valid){const msg=el('small','Controlecijfer klopt niet. Controleer het nummer op het B/L.');msg.className='warn';num.append(msg);}
  for(const [key,title] of Object.entries(fields))grid.append(field(key,title,result.fields[key]??''));
  grid.append(numberField('cartons','Totaal aantal dozen',totals[number]?.cartons??'','1'),numberField('grossKg',unspecifiedWeight?'Totaal gewicht (kg)':'Totaal brutogewicht (kg)',totals[number]?.grossKg??'','0.001'));
  box.append(grid);form.insertBefore(box,save);
 });
 save.hidden=false;
}
let job=0;
file.addEventListener('change',async()=>{
 const token=++job; form.querySelectorAll('fieldset').forEach(e=>e.remove());save.hidden=true;completed.textContent='';
 const doc=file.files[0];if(!doc){show('');return}if(doc.size>20*1024*1024){show('Dit bestand is groter dan 20 MB.');return;}
 show('PDF lokaal uitlezen…');let task;
 try{
  task=getDocument({data:new Uint8Array(await doc.arrayBuffer()),isEvalSupported:false,useSystemFonts:false,disableFontFace:true,isOffscreenCanvasSupported:false,isImageDecoderSupported:false});
  const pdf=await task.promise;if(pdf.numPages>30){show('De proef leest maximaal 30 pagina’s per PDF.');return;}
  const lines=[]; let known=null, columns=null, other=null;
  for(let n=1;n<=pdf.numPages;n++){
   const page=await pdf.getPage(n);const {items}=await page.getTextContent();
   if(n===1){ known=await inspectKnownLayout(page,items); if(!known)columns=inspectColumnsLayout(page,items); if(!known&&!columns)other=inspectMoreLayouts(page,items); }
   const rows=[];
   for(const it of items){
    if(!('str'in it)||!it.str.trim())continue;
    const [, , , , x,y]=it.transform;
    let row=rows.find(r=>Math.abs(r.y-y)<=2);
    if(!row){row={y,parts:[]};rows.push(row);}
    row.parts.push({x,w:it.width,t:it.str});
   }
   for(const row of rows.sort((a,b)=>b.y-a.y)){
    let str='',end=null;
    for(const p of row.parts.sort((a,b)=>a.x-b.x)){str+=(end!==null&&p.x-end>1.8&&!/\s$/.test(str)&&!/^\s/.test(p.t)?' ':'')+p.t;end=p.x+p.w;}
    lines.push(str.trim());
   }
   lines.push('');
  }
  if(token!==job)return;
  const hasText=lines.some(l=>l.trim());
  const result=readBL(lines);
  if(known||columns||other){result.fields=known??columns??other.fields;result.conflicts=[];}
  const totals=readTotals(lines,result.containers,Boolean(known||columns||other));
  if(other&&result.containers.length===1){const n=result.containers[0].number;for(const k of ['cartons','grossKg']){const a=totals[n][k], b=other.total[k];totals[n][k]=(a&&b&&a!==b)?'':(b||a);}}
  render(result,totals,Boolean(columns));
  let msg=!hasText?'Geen tekstlaag gevonden. Dit lijkt op een scan; er draait geen OCR. Vul de velden handmatig in.':result.containers.length?result.containers.length+' mogelijk(e) containernummer(s) gevonden. Controleer de velden per container.':'Geen containernummer herkend. Vul het nummer zelf in.';
  if(known)msg+=' Herkend als bekend B/L-formulier. Het boekingsnummer blijft leeg; een document- of jobreferentie telt niet als boekingsnummer.';
  if(columns)msg+=' Herkend als B/L met kolommen. Het document noemt dit gewicht “Weight”, zonder bruto of netto te specificeren.';
  if(other)msg+=' Herkend formulier: '+other.name+'. Controleer de overgenomen waarden.';
  if(result.conflicts.length)msg+=' Meerdere waarden gevonden voor: '+result.conflicts.map(k=>fields[k]).join(', ')+'. Die velden zijn leeg gelaten.';
  if(result.containers.length>1)msg+=' Transportvelden zijn vooringevuld vanuit hetzelfde document; controleer ze voor elk concept.';
  show(msg);
 }catch(e){if(token===job){show(e.message.startsWith('Te veel')?e.message:e.name==='PasswordException'?'Deze PDF is beveiligd. Kies een lokaal ontgrendelde kopie.':'PDF kon niet worden gelezen. Kies een geldig PDF-bestand.');}}
 finally{try{await task?.destroy();}catch{}}
});
form.addEventListener('submit',e=>{
 e.preventDefault();completed.textContent='';const sections=[...form.querySelectorAll('fieldset')],numbers=[];
 for(const a of sections){const i=a.querySelector('[name=number]');const n=i.value.trim().toUpperCase();
  if(!validContainer(n)){show('Controleer het containernummer '+n+'. Het formaat of controlecijfer klopt niet.');i.focus();return;}
  if(numbers.includes(n)){show('Dit containernummer staat dubbel in de concepten: '+n);i.focus();return;}
  numbers.push(n);
 }
 const rows=sections.map((s,i)=>Object.fromEntries([...s.querySelectorAll('input')].map(x=>[x.name,x.name==='number'?numbers[i]:x.value.trim()])));
 completed.append(el('strong',numbers.length+' testcontainer(s) aangemaakt (alleen op dit scherm).'));
 const items=el('ul');for(const row of rows){const line=el('li',[row.number,row.vessel,row.voyage,row.pod,row.cartons&&nlNumber.format(row.cartons)+' dozen',row.grossKg&&nlNumber.format(row.grossKg)+(form.querySelector('[name=grossKg]')?.parentElement.textContent.includes('bruto')?' kg bruto':' kg')].filter(Boolean).join(' · '));items.append(line);}completed.append(items);
});
