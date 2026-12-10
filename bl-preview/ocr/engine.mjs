import {makePageOcr} from './main-ocr.mjs';
import {decodeImage} from './image-decode.mjs';
import {createWorker,OEM,PSM} from 'tesseract.js';
import {getDocument,GlobalWorkerOptions} from 'pdfjs-dist';
const binary=b=>Uint8Array.from(atob(b),c=>c.charCodeAt(0));
const code=b=>URL.createObjectURL(new Blob([binary(b)],{type:'text/javascript'}));
const ownFiles=new Map();
function local(name,packed){
 if(!ownFiles.has(name))ownFiles.set(name,code(packed));
 return ownFiles.get(name);
}
export async function makeOcr(logger,{compatible=false,onFallback=()=>{}}={}){
 try{await WebAssembly.compile(Uint8Array.of(0,97,115,109,1,0,0,0));}
 catch{throw new Error('De browser laat de lokale OCR-engine niet starten. Probeer de voorbeeld-JPG in een andere door ICT toegestane desktopbrowser.');}
 const options={tessedit_pageseg_mode:PSM.SPARSE_TEXT,user_defined_dpi:'250'};
 if(compatible){
   onFallback();
   const w=await makePageOcr(logger,binary(OCR_LANG));await w.setParameters(options);return w;
 }
 let warning, timer, aborted=false;
 try{
 if(!ownFiles.has('ocrWorker')){
   const head="const __lang=Uint8Array.from(atob("+JSON.stringify(OCR_LANG)+"),c=>c.charCodeAt(0));const __fetch=globalThis.fetch.bind(globalThis);globalThis.fetch=(input,...options)=>String(input)==='https://ocr-bundled.invalid/eng.traineddata.gz'?Promise.resolve(new Response(__lang)):__fetch(input,...options);\n";
   ownFiles.set('ocrWorker',URL.createObjectURL(new Blob([head,binary(OCR_WORKER)],{type:'text/javascript'})));
 }
 const startup=createWorker('eng',OEM.LSTM_ONLY,{
   workerPath:ownFiles.get('ocrWorker'),corePath:local('ocrCore',OCR_CORE)+'#core.js',langPath:'https://ocr-bundled.invalid',
   workerBlobURL:false,cacheMethod:'none',logger,errorHandler:reason=>warning?.(reason)
 });
 startup.then(w=>{if(aborted)void w.terminate();},()=>{});
 const worker=await Promise.race([startup,new Promise((_,no)=>{warning=no;timer=setTimeout(()=>no(new Error('Worker startte niet')),8000);})]);
 await worker.setParameters(options);
 return worker;
 }catch{
  aborted=true;onFallback();const w=await makePageOcr(logger,binary(OCR_LANG));await w.setParameters(options);return w;
 }finally{clearTimeout(timer);warning=undefined;}
}
export async function loadPages(file,pageLimit=3){
 const make=(w,h)=>{const canvas=document.createElement('canvas');canvas.width=Math.ceil(w);canvas.height=Math.ceil(h);return canvas;};
 if(file.type==='application/pdf'||/\.pdf$/i.test(file.name)){
   GlobalWorkerOptions.workerSrc=local('pdf',PDF_WORKER);
   const task=getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,useSystemFonts:false,stopAtErrors:true,maxImageSize:24000000});
   try{
    const doc=await task.promise, pages=[];
    for(let n=1;n<=Math.min(doc.numPages,pageLimit);n++){
      const page=await doc.getPage(n);const base=page.getViewport({scale:1});
      const v=page.getViewport({scale:2600/Math.max(base.width,base.height)});
      const sheet=make(v.width,v.height);await page.render({canvas:sheet,viewport:v,background:'#fff'}).promise;pages.push(sheet);
    }
    return {pages,skipped:Math.max(0,doc.numPages-pageLimit)};
   } finally {await task.destroy();}
 }
 if(!['image/jpeg','image/png'].includes(file.type)&&!/\.(?:jpe?g|png)$/i.test(file.name))throw new Error('Kies een JPG, PNG of gescande PDF.');
 const bitmap=await decodeImage(file);
 try {
  const scale=Math.min(2400/Math.max(bitmap.width,bitmap.height),2);
  const c=make(bitmap.width*scale,bitmap.height*scale); const ctx=c.getContext('2d',{alpha:false});
  ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(bitmap,0,0,c.width,c.height);
  return {pages:[c],skipped:0};
 } finally{bitmap.close?.();}
}
