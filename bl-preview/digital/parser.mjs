export function readBL(lines) {
  const values = {bl: [], booking: [], vessel: [], voyage: [], pol: [], pod: []};
  const labels = [
    ['bl', String.raw`(?:master\s+(?:b\s*[/.\-]?\s*l\.?|bill\s+of\s+lading)(?:\s*(?:number|no\.?|#))?|(?:b\s*[/.\-]?\s*l\.?|bill\s+of\s+lading)\s*(?:number|no\.?|#))`],
    ['booking', String.raw`(?:carrier\s+)?booking\s*(?:number|no\.?|#)`],
    ['vessel', String.raw`(?:ocean\s+)?vessel(?:\s+name)?`],
    ['voyage', String.raw`voyage(?:\s*(?:number|no\.?|#))?`],
    ['pol', String.raw`port\s+of\s+loading`],
    ['pod', String.raw`port\s+of\s+discharge`],
  ];
  const other = String.raw`(?:house\s+(?:b\s*[/.\-]?\s*l\.?|bill\s+of\s+lading)(?:\s*(?:number|no\.?|#))?|exporter(?:'s)?\s+reference|shipper(?:'s)?\s+reference|place\s+of\s+(?:receipt|delivery)|container\s*(?:number|no\.?|#)|seal\s*(?:number|no\.?|#)|for\s+delivery|description\s+of\s+goods|gross\s+weight)`;
  const separator = new RegExp('\\b(?:'+[other,...labels.map(x=>x[1])].join('|')+')(?=\\s|:|$)','gi');
  const ref = /^[a-z0-9][a-z0-9./-]{3,30}$/i;
  const containerRe = /\b([A-Z]{3}U)[ \t-]*(\d{6})[ \t-]*(\d)\b/gi;
  const compact = s => s.replace(/\s+/g,' ').trim();
  const containers = [...new Set(lines.flatMap(l=>[...l.matchAll(containerRe)].map(m=>m.slice(1).join('').toUpperCase())))];
  const clean = (key, value) => {
    const s = compact(value.replace(/^[\s:#-]+/,''));
    if (!s || s.length > 70 || /\b(?:exporter|shipper|house|container|seal|reference)\b/i.test(s) || /^[\d., -]+$/.test(s) && !['bl','booking','voyage'].includes(key)) return '';
    if (key==='bl'||key==='booking') return ref.test(s)&&/\d/.test(s)&&!s.match(containerRe)?s:'';
    if (key==='voyage') return /^[a-z0-9-]{2,12}$/i.test(s)&&/\d/.test(s)?s:'';
    return /[a-z\u00c0-\u00ff]/i.test(s) && /^[a-z0-9\u00c0-\u00ff .,'()/-]+$/i.test(s) ? s : '';
  };
  lines.forEach((line,i)=>{
    const matches=[...line.matchAll(separator)];
    matches.forEach((m,j)=>{
      const key=labels.find(([,p])=>new RegExp('^(?:'+p+')$','i').test(m[0]))?.[0];
      if(!key)return;
      let raw=line.slice(m.index+m[0].length,matches[j+1]?.index??line.length);
      // If the next line is another heading or is not adjacent, don't guess.
      if(!raw.replace(/[\s:#-]/g,'')&&matches.length===1&&i+1<lines.length&&!Array.from(lines[i+1].matchAll(separator)).length)raw=lines[i+1];
      const v=clean(key,raw); if(v&&!values[key].some(p=>p.toUpperCase()===v.toUpperCase())) values[key].push(v);
    });
  });
  const conflicts=Object.keys(values).filter(k=>values[k].length>1);
  return {containers: containers.map(number=>({number,valid:validContainer(number)})), fields:Object.fromEntries(Object.entries(values).map(([k,v])=>[k,v.length===1?v[0]:''])), conflicts};
}
export function validContainer(number){
  if(!/^[A-Z]{3}U\d{7}$/.test(number))return false;
  const values={}; let n=10;
  for(const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'){if(n%11===0)n++;values[c]=n++;}
  const sum=[...number.slice(0,10)].reduce((s,c,i)=>s+(values[c]??Number(c))*2**i,0);
  return (sum%11)%10===Number(number[10]);
}

