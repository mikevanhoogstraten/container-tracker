import {validContainer} from '../digital/parser.mjs';
import {amount} from '../digital/totals.mjs';
const refs=/^[A-Z0-9][A-Z0-9-]{5,25}$/i;
const port=/^[A-Z][A-Z .,'()/-]{2,45}$/i;
const normalize=s=>s.trim().replace(/\s+/g,' ');
export async function inspectOneScan(worker, canvas, raw) {
  const clean=raw.toUpperCase().replace(/[^A-Z0-9]+/g,' ');
  if(!(canvas.width/canvas.height>0.67&&canvas.width/canvas.height<0.76)
    ||!clean.includes('OCEAN NETWORK EXPRESS')||!clean.includes('PORT OF LOADING')||!clean.includes('GROSS WEIGHT')
    ||!/(?:BOOKING|EXPORT REFERENCES)/.test(clean))return null;
  const rects={
    booking:[.577,.080,.191,.014],bl:[.786,.080,.192,.014],
    ship:[.046,.347,.203,.016],pol:[.311,.351,.205,.013],pod:[.046,.376,.217,.015],
    number:[.041,.423,.111,.017],cartons:[.362,.443,.166,.017],grossKg:[.765,.442,.094,.017]
  };
  async function region(name,opts={}){
    const [x,y,w,h]=opts.rect??rects[name];
    const c=document.createElement('canvas'), wid=Math.round(w*canvas.width), hei=Math.round(h*canvas.height);
    c.width=wid*2+32;c.height=hei*2+26;
    const ctx=c.getContext('2d',{alpha:false});
    ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);
    ctx.drawImage(canvas,Math.round(x*canvas.width),Math.round(y*canvas.height),wid,hei,16,13,wid*2,hei*2);
    if(opts.threshold){
      const image=ctx.getImageData(0,0,c.width,c.height);
      for(let j=0;j<image.data.length;j+=4){
        const g=.299*image.data[j]+.587*image.data[j+1]+.114*image.data[j+2];
        image.data[j]=image.data[j+1]=image.data[j+2]=g<opts.threshold?g:255;
      }
      ctx.putImageData(image,0,0);
    }
    await worker.setParameters({tessedit_char_whitelist:opts.whitelist??''});
    const {data}=await worker.recognize(c,{}, {text:true});
    return data.confidence>=(opts.min??69)?normalize(data.text):'';
  }
  await worker.setParameters({tessedit_pageseg_mode:7});
  try {
   const result={};for(const k of Object.keys(rects))result[k]=await region(k);
   let number=result.number.toUpperCase().replace(/\s+/g,'');
   if(!validContainer(number)){
     const letters=await region('number',{rect:[.041,.424,.039,.015],threshold:130,whitelist:'ABCDEFGHIJKLMNOPQRSTUVWXYZ',min:50});
     const digits=[];
     for(const threshold of [145,210]){
       const v=await region('number',{rect:[.080,.424,.064,.015],threshold,whitelist:'0123456789',min:50});
       const c=letters+v.replace(/\s+/g,'');
       if(validContainer(c))digits.push(c);
     }
     if(digits.length&&new Set(digits).size===1)number=digits[0];
   }
   const b=result.bl.toUpperCase().replace(/\s+/g,''),booking=result.booking.toUpperCase().replace(/\s+/g,'');
   const trip=result.ship.match(/^([A-Z][A-Z .'-]{2,40})\s+([A-Z0-9-]{2,12})$/i);
   const box=result.cartons.match(/^([\d.,]+)\s+(?:CARTONS?|CTNS?)\b/i);
   const kg=result.grossKg.replace(/(?<=[.,])\s+(?=\d)/g,'').match(/^([\d.,]+)\s*KGS?\.?$/i);
   return {
     number:validContainer(number)?number:'',
     transport:{
       bl:refs.test(b)&&b.startsWith('ONEY')?b:'',booking:refs.test(booking)&&refs.test(b)&&b==='ONEY'+booking?booking:'',
       vessel:trip&&/\d/.test(trip[2])?trip[1]:'',voyage:trip&&/^\d{3,5}[NEWS]$/i.test(trip[2])?trip[2]:'',
       pol:port.test(result.pol)?result.pol:'',pod:port.test(result.pod)?result.pod:''
     },
     cartons:box?amount(box[1],'cartons',true):'',grossKg:kg?amount(kg[1],'kg',true):''
   };
  }finally{await worker.setParameters({tessedit_pageseg_mode:11,tessedit_char_whitelist:''});}
}
