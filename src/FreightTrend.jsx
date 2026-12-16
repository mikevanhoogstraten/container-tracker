import MarketPanel from './MarketPanel.jsx';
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

 const [region,set]=useState('China'),[port,pick]=useState('Ningbo');
 const series=Object.fromEntries(['20ft','40ft','40ft HQ'].map((m,i)=>{
 const values=trend(region,i);
 return [m,Object.fromEntries(periods.map((d,j)=>[d,{...values[j],price:values[j]?.value}]))];
 }));
 return <MarketPanel title="Containerprijzen" section="ZEEVRACHT" unit="USD / container" freight meta={<>{region} → Noord-Europa · USD per container<br/><small>Regionale indicatie · december 2026</small></>} group={region} groups={['China','India']} onGroup={g=>{set(g);pick(g==='China'?'Ningbo':'Nhava Sheva')}} route={<><select aria-label="Vertrekhaven" value={port} onChange={e=>pick(e.target.value)}>{Object.keys(ports).filter(k=>ports[k]===region).map(k=><option key={k}>{k}</option>)}</select><b>→ Rotterdam</b></>} series={series} last={periods.at(-1)}>
 <p>Vertrekhavens binnen hetzelfde land delen één regionale reeks. Gestippelde lijnen raken een geraamde maand. De vergelijking gebruikt marktprijzen, niet de eigen boekingsprijs.</p>
 <p>Per maand tellen beschikbare spotindices even zwaar. Binnen een index middelen we beschikbare weekpeilingen; Shipzy-weken worden naar kalenderdagen verdeeld. Bij ontbrekende spotdata volgen gepubliceerde tarieven van MSC of CMA CGM. Lokale kosten en toeslagen verschillen per bron. Een maatraming gebruikt de dichtstbijzijnde bekende maatverhouding; een tussenraming verbindt omliggende maanden.</p>
    <p><a href="https://www.mexcor.net/en/container-rate-history">Drewry WCI via MEXCOR</a> · <a href="https://terminal.freightos.com/">Freightos Baltic Index</a> · <a href={'https://shipzy.ai/freight-index/sfi-'+(region==='China'?'01':'07')}>Shipzy</a> · <a href="https://www.drewry.co.uk/">Drewry India</a> · MSC (Nhava Sheva–Antwerpen) · CMA CGM (Noord-Europa).</p></MarketPanel>;}