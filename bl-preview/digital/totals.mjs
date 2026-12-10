const number=String.raw`(\d+(?:(?:[.,]|[ \u00a0\u202f](?=\d{3}(?:\D|$)))\d+)*)`;
const cartonsLabel=String.raw`(?:total\s+(?:no\.?\s+of\s+|number\s+of\s+)?cartons|total\s+ctns\.?)`;
const grossLabel=String.raw`(?:total\s+)?gross\s+(?:weight|wt\.?)`;
const cartonsUnit=String.raw`(?:cartons?|ctns?)`;
const kiloUnit=String.raw`(?:kilograms?|kgs?)`;
export function amount(raw,kind,english){
 const s=raw.trim().replace(/[\u00a0\u202f]/g,' ');
 if(kind==='cartons'){
   const grouped=/^\d{1,3}([., ])\d{3}(?:\1\d{3})*$/;
   if(!/^\d+$/.test(s)&&!grouped.test(s))return '';
   const n=Number(s.replace(/[., ]/g,''));
   return Number.isSafeInteger(n)&&n>0?String(n):'';
 }
 let plain='';
 if(/^\d+$/.test(s))plain=s;
 else if(/^\d{1,3}(?:,\d{3})+\.\d{1,3}$/.test(s))plain=s.replaceAll(',','');
 else if(/^\d{1,3}(?:\.\d{3})+,\d{1,3}$/.test(s))plain=s.replaceAll('.','').replace(',','.');
 else if(/^\d{1,3}(?: \d{3})+(?:[.,]\d{1,3})?$/.test(s))plain=s.replaceAll(' ','').replace(',','.');
 else if(/^\d+[.,]\d{1,2}$/.test(s))plain=s.replace(',','.');
 else if(/^\d{4,}[.,]\d{3}$/.test(s))plain=s.replace(',','.');
 else if(/^\d{1,3}([.,])\d{3}(?:\1\d{3})+$/.test(s))plain=s.replace(/[.,]/g,'');
 else if(english&&/^\d{1,3},\d{3}$/.test(s))plain=s.replace(',','');
 else if(english&&/^\d{1,3}\.\d{3}$/.test(s))plain=s;
 const n=Number(plain);
 return plain&&Number.isFinite(n)&&n>0&&n<=Number.MAX_SAFE_INTEGER?String(n):'';
}
function parse(s,pattern,kind,english){
 return [...s.matchAll(new RegExp(pattern,'gi'))].map(m=>amount(m[1],kind,english));
}
function single(vals){
 const values=[...new Set(vals)];
 return values.length===1?values[0]:'';
}
export function readTotals(lines, containers, known){
 const rowNumbers=new Set(containers.map(x=>x.number));
 const grams=new Map(), boxes=new Map();
 function add(map,n,vals){if(vals.length)map.set(n,[...(map.get(n)??[]),...vals]);}
 const labeledBoxes='\\b'+cartonsLabel+'\\s*[#:=-]?\\s*'+number+'(?![\\d.,])(?:\\s*'+cartonsUnit+'\\b)?';
 const labeledKg='\\b'+grossLabel+'\\s*(?:\\(\\s*'+kiloUnit+'\\s*\\)\\s*)?[#:=-]?\\s*'+number+'\\s*'+kiloUnit+'\\b';
 const labeledKgHeaderUnits='\\b'+grossLabel+'\\s*\\(\\s*'+kiloUnit+'\\s*\\)\\s*[#:=-]?\\s*'+number+'(?![\\d.,])';
 for(let i=0;i<lines.length;i++){
   const line=lines[i];
   const found=[...new Set([...line.matchAll(/\b([A-Z]{3}U)[ \t-]*(\d{6})[ \t-]*(\d)\b/gi)].map(m=>m.slice(1).join('').toUpperCase()))].filter(n=>rowNumbers.has(n));
   if(found.length>1)continue;
   if(found.length===1){
     const n=found[0];
     if(known){
       add(boxes,n,parse(line,number+'\\s*'+cartonsUnit+'\\b','cartons',true));
       add(grams,n,parse(line,number+'\\s*'+kiloUnit+'\\b','kg',true));
     }else{
       add(boxes,n,parse(line,labeledBoxes,'cartons',false));
       add(grams,n,parse(line,labeledKg,'kg',false));
     }
     continue;
   }
   if(containers.length!==1||known)continue;
   const n=containers[0].number;
   const onlyHeader=new RegExp('^\\s*(?:'+cartonsLabel+'|'+grossLabel+')(?:\\s*\\('+kiloUnit+'\\))?\\s*[:=]?\\s*$','i');
   const onlyValue=new RegExp('^\\s*'+number+'\\s*(?:'+cartonsUnit+'|'+kiloUnit+')?\\s*$','i');
   const next=lines[i+1]??'';
   const text=onlyHeader.test(line)&&onlyValue.test(next)?line+' '+next:line;
   add(boxes,n,parse(text,labeledBoxes,'cartons',false));
   const kg=parse(text,labeledKg,'kg',false);
   add(grams,n,kg.length?kg:parse(text,labeledKgHeaderUnits,'kg',false));
 }
 return Object.fromEntries(containers.map(({number:n})=>[n,{cartons:single(boxes.get(n)??[]),grossKg:single(grams.get(n)??[])}]));
}

