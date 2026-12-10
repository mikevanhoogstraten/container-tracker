import backend from 'tesseract.js/src/worker-script/index.js';
let sequence=0;
function yieldForPaint(){
 return new Promise(resolve=>setTimeout(resolve,30));
}
export async function makePageOcr(logger, language){
 const Core=globalThis.TesseractCore;
 if(typeof Core!=='function')throw new Error('Lokale OCR-module is niet beschikbaar.');
 backend.setAdapter({getCore:async()=>Core,readCache:async()=>undefined});
 const raw=new Uint8Array(await new Response(new Blob([language]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
 const run=(action,payload)=>new Promise((resolve,reject)=>{
  backend.dispatchHandlers({action,workerId:'local-page',jobId:String(++sequence),payload},message=>{
   if(message.status==='resolve')resolve({data:message.data});
   else if(message.status==='reject')reject(new Error(String(message.data).slice(0,200)));
   else if(message.status==='progress')logger(message.data);
  });
 });
 await yieldForPaint();
 await run('load',{options:{lstmOnly:true,logging:false}});
 await run('loadLanguage',{langs:[{code:'eng',data:raw}],options:{cacheMethod:'none',lstmOnly:true,gzip:true}});
 await run('initialize',{langs:'eng',oem:1,config:{}});
 return {
  setParameters:params=>run('setParameters',{params}),
  recognize:async (canvas,options,output)=>{
    const blob=await new Promise((ok,no)=>canvas.toBlob(b=>b?ok(b):no(new Error('Afbeelding kon niet worden voorbereid.')),'image/png'));
    const image=new Uint8Array(await blob.arrayBuffer());
    await yieldForPaint();
    return run('recognize',{image,options,output});
  },
  terminate:()=>run('terminate',{})
 };
}
