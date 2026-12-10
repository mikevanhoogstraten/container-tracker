import {build} from 'esbuild';
import {readFile,mkdir,writeFile,cp} from 'node:fs/promises';
const packed=async(path)=>JSON.stringify((await readFile(path)).toString('base64'));
const escapeScripts=s=>s.replace(/<\/script/gi,'<\\/script');
const pdf=await packed('node_modules/pdfjs-dist/build/pdf.worker.mjs');
const corePath='node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js';
const out='src/generated-bl-preview';
await mkdir(out,{recursive:true});
for(const mode of ['digital','ocr']){
 const hasOcr=mode==='ocr';
 const define=hasOcr?{PDF_WORKER:pdf,OCR_WORKER:await packed('node_modules/tesseract.js/dist/worker.min.js'),OCR_CORE:await packed(corePath),OCR_LANG:await packed('node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz')}:{WORKER_B64:pdf};
 const b=await build({entryPoints:[hasOcr?'bl-preview/ocr/app.mjs':'bl-preview/digital/ui.mjs'],bundle:true,format:'esm',target:'chrome120',minify:true,write:false,define});
 let h=await readFile('bl-preview/'+mode+'/template.html','utf8');
 // Some browser engines block default submission in an opaque sandbox. Submit
 // handlers are JS-only and CSP forbids all form actions and external requests.
 if(hasOcr)h=h.replace('___LOCAL_CORE___',()=>escapeScripts(Buffer.from(JSON.parse(define.OCR_CORE),'base64').toString('utf8')));
 h=h.replace(hasOcr?'___CODE___':'__SCRIPT__',()=>escapeScripts(b.outputFiles[0].text));
 await writeFile(out+'/'+mode+'.js','export default '+JSON.stringify(h)+';\n');
}
await mkdir('public/bl-preview-licenses',{recursive:true});
await cp('bl-preview/licenses','public/bl-preview-licenses',{recursive:true});
