export async function decodeImage(file) {
 const type=/\.(?:png)$/i.test(file.name)||file.type==='image/png'?'image/png':'image/jpeg';
 // Materialize the selected bytes before decoding; File handles on RDS
 // or network drives may not behave like an ordinary memory blob.
 let source;
 try{source=new Blob([await file.arrayBuffer()],{type});}
 catch{throw new Error('Bestand niet leesbaar. Kopieer de JPG eerst naar een lokale map en probeer opnieuw.');}
 if(typeof createImageBitmap==='function'){
   try{return await createImageBitmap(source,{imageOrientation:'from-image'});}
   catch{try{return await createImageBitmap(source);}catch{}}
 }
 const url=URL.createObjectURL(source);
 try{
  return await new Promise((ok,no)=>{
   const i=document.createElement('img');i.onload=()=>ok(i);i.onerror=()=>no(new Error('De browser kan de afbeelding niet openen. Test eerst de voorbeeld-JPG.'));i.src=url;
  });
 }finally{URL.revokeObjectURL(url);}
}
