import {inspectOneScan} from './one-scan.mjs';
import {makeOcr,loadPages} from './engine.mjs';
import {parseScans} from './ocr-fields.mjs';
import {validContainer} from '../digital/parser.mjs';
const $=s=>document.querySelector(s), el=(tag,text)=>{const a=document.createElement(tag);if(text)a.textContent=text;return a;};
const file=$('#file'), status=$('#status'), drafts=$('#drafts'), page=$('#page'), view=$('#preview'), recognized=$('#recognized'), result=$('#results'), source=$('#source');
let pages=[], reads=[];
const fields={bl:'B/L-nummer (controleer het type)',booking:'Boekingsnummer',vessel:'Schip',voyage:'Reisnummer',pol:'Laadhaven',pod:'Loshaven',cartons:'Totaal aantal dozen',grossKg:'Totaal brutogewicht (kg)'};
function add(box,key,label,value){
 const l=el('label',label),i=el('input');i.name=key;i.value=value??'';i.autocomplete='off';i.spellcheck=false;i.maxLength=key==='number'?11:100;
 if(['cartons','grossKg'].includes(key)){i.type='number';i.step=key==='cartons'?'1':'0.001';i.min='0';i.inputMode=key==='cartons'?'numeric':'decimal';}
 if(key==='number')i.required=true;
 if(i.value){const m=el('small',' · OCR');m.className='warn';l.append(m);}
 l.append(i);box.append(l);
}
function display(){
 const n=Number(page.value)||0;view.replaceChildren(pages[n]);recognized.textContent=reads[n]?.text??'';
}
page.onchange=display;
$('#zoom').onclick=()=>{const on=view.classList.toggle('zoomed');$('#zoom').setAttribute('aria-pressed',String(on));$('#zoom').textContent=on?'Verkleinen':'Vergroten';};
$('#cancel').onclick=()=>{if(window.parent!==window)window.parent.postMessage('tracker:bl-reset','*');else location.reload();};
file.value='';
if(/iPad|iPhone|Android/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)){file.disabled=true;status.textContent='Deze proef is alleen voor desktop. Open het bestand op je computer.';}
file.onchange=async()=>{
 const doc=file.files[0];if(!doc)return;
 result.hidden=true;source.hidden=true;drafts.replaceChildren();page.replaceChildren();view.replaceChildren();recognized.textContent='';
 $('#completed').textContent='';$('#reviewed').checked=false;pages=[];reads=[];
 if(doc.size>20*1024*1024){status.textContent='Het bestand is groter dan 20 MB.';return;}
 file.disabled=true;$('#cancel').hidden=false;status.textContent='OCR lokaal voorbereiden…';
 let worker,timed,one=null,stage='afbeelding openen';
 try{
  const loaded=await loadPages(doc);
  pages=loaded.pages;let index=0;
  pages.forEach((_,i)=>{const o=el('option',String(i+1));o.value=String(i);page.append(o);});
  source.hidden=false;display();
  stage='OCR-engine starten';
  const deadline=new Promise((_,no)=>{timed=setTimeout(()=>no(new Error('De OCR-proef duurde te lang. Probeer één scherpe pagina.')),150000);});
  await Promise.race([deadline,(async()=>{
   worker=await makeOcr(state=>{
     if(state.status==='recognizing text'&&index<pages.length)status.textContent='Pagina '+(index+1)+' van '+pages.length+' lezen… '+Math.round(state.progress*100)+'%';
   },{compatible:$('#compatible').checked,onFallback:()=>{status.textContent='OCR lokaal starten in compatibiliteitsmodus…';}});
   for(const canvas of pages){
     stage='pagina '+(index+1)+' lezen';
     const {data}=await worker.recognize(canvas,{}, {text:true,tsv:true});
     reads.push({tsv:data.tsv,text:data.text,width:canvas.width,height:canvas.height});index++;
   }
   if(pages.length===1){
     stage='B/L-velden controleren';status.textContent='B/L-velden controleren…';
     try{one=await inspectOneScan(worker,pages[0],reads[0].text);}catch{}
   }
  })()]);
  stage='concept opbouwen';
  const parsed=parseScans(reads);
  if(one){
    for(const [k,v] of Object.entries(one.transport))if(v){
      if(parsed.transport[k]&&parsed.transport[k].toUpperCase()!==v.toUpperCase())parsed.transport[k]='';
      else parsed.transport[k]=v;
    }
    if(!parsed.containers.length&&one.number)parsed.containers.push({number:one.number,valid:true});
    if(parsed.containers.length===1&&parsed.containers[0].number===one.number){
      const t=parsed.totals[one.number]??={cartons:'',grossKg:''};
      for(const field of ['cartons','grossKg'])if(one[field])t[field]=t[field]&&t[field]!==one[field]?'':one[field];
    }
  }
  if(parsed.containers.length>20)throw new Error('Meer dan twintig mogelijke containers. Gebruik een kortere scan.');
  const rows=parsed.containers.length?parsed.containers:[{number:''}];
  for(const {number} of rows){
   const b=el('fieldset');b.append(el('legend','Containerconcept'));
   const grid=el('div');grid.className='fields';add(grid,'number','Containernummer',number);
   for(const [key,label] of Object.entries(fields))add(grid,key,label,parsed.transport[key]??parsed.totals[number]?.[key]);
   b.append(grid);drafts.append(b);
  }
  source.hidden=false;result.hidden=false;display();
  status.textContent=(parsed.containers.length?'OCR klaar. Controleer de suggesties; onzekere velden zijn leeg gelaten.':'OCR klaar. Geen betrouwbaar containernummer herkend; vul het handmatig in.')+(loaded.skipped?' Alleen de eerste drie pagina’s zijn gelezen.':'');
 }catch(e){status.textContent=/^(?:Kies |De OCR-proef duurde|Meer dan|Bestand niet leesbaar|De browser)/.test(e?.message)?e.message:'De proef stopte bij: '+stage+'. Probeer eerst de bijgevoegde voorbeeld-JPG.';}
 finally{clearTimeout(timed);try{await worker?.terminate();}catch{}file.disabled=false;$('#cancel').hidden=true;}
};
$('#form').onsubmit=e=>{
 e.preventDefault();const found=new Set();
 for(const i of drafts.querySelectorAll('[name=number]')){
   const n=i.value.trim().toUpperCase();
   if(!validContainer(n)){status.textContent='Controleer het containernummer. Het formaat of controlecijfer klopt niet.';i.focus();return;}
   if(found.has(n)){status.textContent='Een containernummer staat meerdere keren in het concept.';i.focus();return;}
   found.add(n);
 }
 $('#completed').textContent=found.size+' testconcept'+(found.size===1?'':'en')+' bevestigd. Er is niets opgeslagen in de live tracker.';
};
