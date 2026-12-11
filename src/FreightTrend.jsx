import React, { useState } from 'react';
import market from './freight-months.json';

const asia = 'fak-rates-from-asia-to-north-europe';
const india = 'fak-rates-from-the-indian-subcontinent-to-north-europe-the-mediterranean-amp-north-africa';
// Each row is a published rate snapshot, effective on the specified day.
const rows = {
  China: [
    ['01-01', 2000, 3600, 5269, asia], ['03-01', 1750, 3100, 5306, asia],
    ['04-01', 2000, 3500, 5379, asia], ['05-15', 1950, 3500, 5415, asia],
    ['06-01', 2900, 4700, 5435, asia], ['07-15', 4100, 7000, 5512, asia]
  ],
  India: [
    ['02-15', 2400, 2400, 5299, india], ['03-15', 3000, 3000, 5328, india],
    ['04-01', 4000, 4000, 5368, india],
    ['06-15', 4500, 4500, 5468, 'fak-rates-from-indian-subcontinent-to-north-europe-the-mediterranean-amp-north-africa'],
    ['07-01', 5000, 5000, 5480, india],
    ['08-15', 7500, 7500, 5537, 'fak-rates-north-west-india-south-east-india-sri-lanka-amp-pakistan-to-north-europe-the-mediterranean-amp-north-africa']
  ]
};
const ports = {Hazira:'India','Nhava Sheva':'India',Ningbo:'China',Tianjin:'China',Xiamen:'China'};
const months = ['jan','feb','mrt','apr','mei','jun','jul','aug','sep','okt','nov','dec'];
const dollar = value => '$ ' + value.toLocaleString('nl-NL');
const periods = Array.from({length:24}, (_,i) => (2025+Math.floor(i/12))+'-'+String(1+i%12).padStart(2,'0'));
const types = ['20ft','40ft','40ftHQ'];
const mean = values => Math.round(values.reduce((sum,n)=>sum+n,0)/values.length);

function monthValue(region, date, type) {
  const sources = market[region+'/'+date] || [];
  const usable = sources.filter(item=>item.rates[type]!=null);
  const spot = usable.filter(item=>item.source!=='MSC Antwerpen');
  const tariffs = usable.filter(item=>item.source==='MSC Antwerpen');
  const snapshot = date.startsWith('2026') && rows[region].find(([day])=>day.startsWith(date.slice(5)));
  if (snapshot && (type!==2 || region==='China')) {
    tariffs.push({source:'CMA CGM', rates:[snapshot[1],snapshot[2],snapshot[2]]});
  }
  const input = spot.length ? spot : tariffs;
  if (!input.length) return null;
  return {value:mean(input.map(item=>item.rates[type])), label:spot.length?'Spotbenchmark':'Gepubliceerd tarief',
    detail:input.map(item=>item.source+' '+dollar(item.rates[type])).join(' · ')};
}

function trend(region,type) {
  const direct = periods.map(date=>monthValue(region,date,type));
  const forty = periods.map(date=>monthValue(region,date,1));
  // A paired size ratio is used only when both sizes have a quote from the same source.
  const ratios = [];
  periods.forEach((date,i)=>{
    const entries = market[region+'/'+date] || [];
    const paired = entries.filter(entry=>entry.rates[type] && entry.rates[1]);
    const rate = date.startsWith('2026') && rows[region].find(([day])=>day.startsWith(date.slice(5)));
    if (paired.length) ratios.push({i, ratio:paired[0].rates[type]/paired[0].rates[1], source:paired[0].source});
    else if (rate && (type!==2 || region==='China')) ratios.push({i,ratio:type===0?rate[1]/rate[2]:1,source:'CMA CGM'});
  });
  const marked = direct.map((point,i)=>{
    if (point || !forty[i] || !ratios.length) return point;
    const pair = ratios.reduce((a,b)=>Math.abs(a.i-i)<=Math.abs(b.i-i)?a:b);
    return {value:Math.round(forty[i].value*pair.ratio), label:'Maatraming',detail:'40ft '+dollar(forty[i].value)+' × '+pair.ratio.toFixed(3)+' · maatverhouding '+pair.source+' '+periods[pair.i]};
  });
  return marked.map((point,i)=>{
    if (point) return point;
    let left=i-1,right=i+1;
    while(left>=0 && !marked[left]) left--;
    while(right<marked.length && !marked[right]) right++;
    if(left<0 || right===marked.length) return null;
    return {value:Math.round(marked[left].value+(marked[right].value-marked[left].value)*(i-left)/(right-left)),label:'Tussenraming',detail:'Lineair tussen '+periods[left]+' en '+periods[right]};
  });
}
export default function FreightTrend() {
  const [port,setPort]=useState('Nhava Sheva');
  const [size,setSize]=useState('40ft');
  const [year,setYear]=useState('2026');
  const region=ports[port];
  const series=trend(region,types.indexOf(size)).slice(year==='2025'?0:12,year==='2025'?12:24);
  const step=Math.max(500,Math.ceil(Math.max(...series.map(p=>p?.value || 0))/4000)*1000);
  const x=i=>65+i*46;
  const y=v=>172-144*v/(4*step);
  return <section><h2>Containervervoer naar Rotterdam</h2>
    <label>Vertrekhaven <select value={port} onChange={e=>setPort(e.target.value)}>{Object.keys(ports).map(v=><option key={v}>{v}</option>)}</select></label>
    <label> Container <select value={size} onChange={e=>setSize(e.target.value)}>{types.map(v=><option key={v}>{v}</option>)}</select></label>
    <label> Jaar <select value={year} onChange={e=>setYear(e.target.value)}><option>2025</option><option>2026</option></select></label>
    <p>{region} → Noord-Europa · USD per container · regionale indicatie voor {port} → Rotterdam.</p>
    <svg viewBox="0 0 620 205" style={{width:'100%',maxWidth:880}} role="img" aria-label={'Maandtrend '+year+' voor '+port+', '+size}>
      {[0,1,2,3,4].map(t=><g key={t}><line x1="62" x2="580" y1={y(t*step)} y2={y(t*step)} stroke="#45475a"/><text x="54" y={y(t*step)+4} textAnchor="end" fill="currentColor" fontSize="12">{dollar(t*step)}</text></g>)}
      {series.map((p,i)=><g key={i}><text x={x(i)} y="195" textAnchor="middle" fill="currentColor" fontSize="12">{months[i]}</text>
        {p && i>0 && series[i-1] && <line x1={x(i-1)} x2={x(i)} y1={y(series[i-1].value)} y2={y(p.value)} stroke="#89b4fa" strokeWidth="3" strokeDasharray={/raming/.test(p.label+series[i-1].label)?'4 4':undefined}/>}
        {p && <circle cx={x(i)} cy={y(p.value)} r="5" fill={/raming/.test(p.label)?'#fab387':'#89b4fa'}><title>{months[i]} · {dollar(p.value)} · {p.label}</title></circle>}</g>)}
    </svg>
    <p>Oranje = raming. December 2026 is voorlopig. Peildatum 11 december 2026.</p>
    <table><thead><tr><th>Maand</th><th>USD/container</th><th>Onderbouwing</th></tr></thead><tbody>
      {series.map((p,i)=><tr key={i}><td>{months[i]} {year}</td><td>{p?dollar(p.value):'—'}</td><td>{p && <details><summary>{p.label}</summary>{p.detail}</details>}</td></tr>)}</tbody></table>
    <details><summary>Bronnen en berekening</summary><p>Per maand tellen beschikbare spotindices even zwaar. Binnen een index middelen we beschikbare weekpeilingen; Shipzy-weken worden naar kalenderdagen verdeeld. Bij ontbrekende spotdata volgen gepubliceerde tarieven van MSC of CMA CGM. Lokale kosten en toeslagen verschillen per bron. Een maatraming gebruikt de dichtstbijzijnde bekende maatverhouding; een tussenraming verbindt omliggende maanden.</p>
    <p><a href="https://www.mexcor.net/en/container-rate-history">Drewry WCI via MEXCOR</a> · <a href="https://terminal.freightos.com/">Freightos Baltic Index</a> · <a href={'https://shipzy.ai/freight-index/sfi-'+(region==='China'?'01':'07')}>Shipzy</a> · <a href="https://www.drewry.co.uk/">Drewry India</a> · MSC (Nhava Sheva–Antwerpen) · CMA CGM (Noord-Europa).</p></details>
  </section>;
}
