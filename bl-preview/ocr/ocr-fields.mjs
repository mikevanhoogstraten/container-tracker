import {readBL,validContainer} from '../digital/parser.mjs';
import {readTotals,amount} from '../digital/totals.mjs';

export function tsvRows(tsv) {
 const groups=new Map();
 for(const line of String(tsv??'').split('\n').slice(1)){
  const a=line.split('\t'); if(a[0]!=='5'||a.length<12)continue;
  const word=a.slice(11).join(' ').trim();if(!word)continue;
  const id=a.slice(1,5).join('/'); const x=+a[6], y=+a[7], w=+a[8], h=+a[9], conf=+a[10];
  if(![x,y,w,h,conf].every(Number.isFinite)||w<=0||h<=0)continue;
  if(!groups.has(id))groups.set(id,[]);
  groups.get(id).push({x,y,w,h,conf,word});
 }
 return [...groups.values()].map(g=>g.sort((a,b)=>a.x-b.x)).sort((a,b)=>a[0].y-b[0].y||a[0].x-b[0].x);
}

const labels=[
 ['route',/^(?:ocean\s+)?vessel\s*[/&-]\s*(?:voyage|voy\.?)\s*(?:no\.?)?\s*[:.]?$/i],
 ['bl',/^(?:master\s+)?(?:bill\s+of\s+lading|b\s*\/\s*l)\s*(?:no\s*\.?|number|#)\s*[:.]?$/i],
 ['booking',/^(?:carrier\s+)?booking\s*(?:number|no\s*\.?|ref(?:erence)?\.?|#)\s*[:.]?$/i],
 ['vessel',/^(?:ocean\s+)?vessel(?:\s+name)?\s*[:.]?$/i],
 ['voyage',/^voyage(?:\s*(?:number|no\s*\.?|#))?\s*[:.]?$/i],
 ['pol',/^port\s+of\s+loading\s*[:.]?$/i],
 ['pod',/^port\s+of\s+discharge\s*[:.]?$/i],
 ['cartons',/^total\s+(?:(?:number|no\.?)\s+of\s+)?(?:cartons|ctns)\s*[:.]?$/i],
 ['grossKg',/^(?:total\s+)?gross\s+weight(?:\s*\(\s*kgs?\s*\))?\s*[:.]?$/i]
];
const tokenOnly=(key,v)=>{
 if(['vessel','pol','pod'].includes(key)&&/\b(?:voyage|flag|port of|booking|reference)\b/i.test(v))return '';
 if(key==='bl'||key==='booking')return /^[A-Z0-9][A-Z0-9./-]{3,30}$/i.test(v)&&/\d/.test(v)&&!validContainer(v.toUpperCase())?v:'';
 if(key==='voyage')return /^[A-Z0-9-]{2,12}$/i.test(v)&&/\d/.test(v)?v:'';
 if(key==='cartons')return /^\d[\d., ]*(?:\s*CTNS?|\s*CARTONS)?$/i.test(v)?amount(v.replace(/(?:CTNS?|CARTONS)$/i,''),'cartons',false):'';
 if(key==='grossKg')return /^\d[\d., ]*\s*KGS?\.?$/i.test(v)?amount(v.replace(/KGS?\.?$/i,''),'kg',false):'';
 return /^[A-Z][A-Z0-9 .,'()/-]{1,48}$/i.test(v)&&!labels.some(([,rx])=>rx.test(v))?v:'';
};
const unique=values=>{const found=[...new Map(values.filter(Boolean).map(v=>[v.toUpperCase(),v])).values()];return found.length===1?found[0]:'';};
export function parseScans(pages){
 const transport={}, amounts={}, all=[], rawCandidates=new Set();
 const pick={}; const byCarton=new Map();
 for(const page of pages){
   const lines=tsvRows(page.tsv);
   const cn=/\b([A-Z]{3}U)[ \t-]*(\d{6})[ \t-]*(\d)\b/gi;
   const good=(r,match,min)=>{let x=0;return r.every(w=>{const left=x;x+=w.word.length+1;return left+w.word.length<=match.index||left>=match.index+match[0].length||w.conf>=min;});};
   const clear=lines.map(r=>{
      const text=r.map(w=>w.word).join(' ');const loose=readBL([text]).containers;
      loose.forEach(o=>rawCandidates.add(o.number));
      const ids=[...text.matchAll(cn)].filter(m=>good(r,m,68)).map(m=>m.slice(1).join('').toUpperCase()).filter(validContainer);
      for(const number of ids)all.push({number,valid:true});
      if(ids.length===1){
        const cartons=[...text.matchAll(/(?:^|[^\d.])([\d.,]+)\s*(?:CARTONS?|CTNS?)\b/gi)].filter(m=>good(r,m,75)).map(m=>amount(m[1],'cartons',false)).filter(Boolean);
        if(cartons.length)byCarton.set(ids[0],[...(byCarton.get(ids[0])??[]),...cartons]);
      }
      return r.every(w=>w.conf>=76)?text:'';
   });
   const inline=readBL(clear.flatMap(s=>[s,'']));
   all.push(...inline.containers.filter(c=>c.valid));
   for(const [k,v] of Object.entries(inline.fields)) if(v)(pick[k]??=[]).push(v);
   for(const k of inline.conflicts) (pick[k]??=[]).push('__conflict__');
   for(const line of lines){
     const cleanLabel=s=>s.replace(/^\s*\(\d{1,2}\)\s*/,'').replace(/\s*([:.])\s*$/,'$1').trim();
     const save=(key, v)=>{
       if(key==='route'){
         const m=v.match(/^([A-Z][A-Z0-9 .'-]{2,43}?)\s*(?:[/\-]\s*|\s+)([A-Z0-9-]{2,12})$/i);
         if(m&&/\d/.test(m[2])){(pick.vessel??=[]).push(m[1].trim());(pick.voyage??=[]).push(m[2]);}
       }else{
         const value=tokenOnly(key,v);if(value)(pick[key]??=[]).push(value);
       }
     };
     for(let cut=1;cut<Math.min(line.length,10);cut++){
        const prefix=line.slice(0,cut), rest=line.slice(cut);
        const heading=cleanLabel(prefix.map(w=>w.word).join(' '));
        const matched=prefix.every(w=>w.conf>=40)&&labels.find(([,re])=>re.test(heading));
        if(matched&&rest.every(w=>w.conf>=76))save(matched[0],rest.map(w=>w.word).join(' '));
     }
     const label=cleanLabel(line.map(w=>w.word).join(' '));
     const match=line.every(w=>w.conf>=40)&&labels.find(([,re])=>re.test(label));if(!match)continue;
     const key=match[0], left=line[0].x, bottom=Math.max(...line.map(w=>w.y+w.h)),height=Math.max(...line.map(w=>w.h));
     const candidates=lines.filter(r=>r!==line&&Math.abs(r[0].x-left)<=Math.max(height*0.65,page.width*.012)&&r[0].y>=bottom-2&&r[0].y<=bottom+Math.max(height*2.7,page.height*.012)).sort((a,b)=>a[0].y-b[0].y);
     const next=candidates[0];
     if(!next||next.some(w=>w.conf<76))continue;
     save(key,next.map(w=>w.word).join(' '));
   }
   for(const r of clear.filter(Boolean))amounts[r]=true;
 }
 for(const k of ['bl','booking','vessel','voyage','pol','pod'])transport[k]=unique((pick[k]??[]).includes('__conflict__')?[]:pick[k]??[]);
 for(const k of ['vessel','pol','pod'])if(/\b(?:voyage|flag|port of|booking|reference)\b/i.test(transport[k]))transport[k]='';
 const containers=[...new Map(all.map(c=>[c.number,c])).values()];
 const totals=readTotals(Object.keys(amounts),containers,false);
 for(const c of containers)totals[c.number].cartons=unique([totals[c.number].cartons,...(byCarton.get(c.number)??[])]);
 if(containers.length===1){
    const t=totals[containers[0].number];
    for(const k of ['cartons','grossKg'])t[k]=unique([t[k],...(pick[k]??[])]);
 }
 return {containers,transport,totals,uncertain:[...rawCandidates].some(n=>!containers.some(c=>c.number===n))};
}
