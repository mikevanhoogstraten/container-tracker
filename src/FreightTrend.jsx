import React, { useState } from 'react';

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
export default function FreightTrend() {
  const [port, setPort] = useState('Nhava Sheva');
  const [size, setSize] = useState('40ft');
  const region = ports[port];
  const series = rows[region].map(([date, small, large, id, slug]) => ({
    date, month: Number(date.slice(0,2))-1, rate: size === '20ft' ? small : large,
    url: 'https://www.cma-cgm.com/news/' + id + '/' + slug
  }));
  const x = month => 65 + month*46;
  const y = rate => 174-rate/50;
  return <section aria-label="Containervervoer">
    <h2>Containervervoer naar Rotterdam</h2>
    <label>Vertrekhaven <select value={port} onChange={event => setPort(event.target.value)}>{Object.keys(ports).map(name => <option key={name}>{name}</option>)}</select></label>
    <label> Container <select value={size} onChange={event => setSize(event.target.value)}>{['20ft','40ft','40ftHQ'].map(name => <option key={name}>{name}</option>)}</select></label>
    <p>{region === 'India' ? 'Noordwest-India' : 'Azië'} → Noord-Europa · USD per container · 2026</p>
    <p>Regionale CMA CGM-tarieven voor de gekozen route. Eén gepubliceerde tariefpeiling per beschikbare maand. Lokale kosten en aanvullende toeslagen kunnen erbij komen.</p>
    {region === 'India' && size === '40ftHQ' && <p>Voor 40ftHQ toont de lijn het standaard 40ft-tarief als indicatie. Een apart HQ-tarief ontbreekt in deze bron.</p>}
    <svg viewBox="0 0 620 205" style={{width:'100%',maxWidth:880}} role="img" aria-label={'Maandtrend in dollars voor '+port+' naar Rotterdam, '+size}>
      {[0,2000,4000,6000,8000].map(tick => <g key={tick}><line x1="62" x2="580" y1={y(tick)} y2={y(tick)} stroke="#45475a"/><text x="54" y={y(tick)+4} textAnchor="end" fill="currentColor" fontSize="12">{dollar(tick)}</text></g>)}
      {months.map((label,i) => <text key={label} x={x(i)} y="195" textAnchor="middle" fill="currentColor" fontSize="12">{label}</text>)}
      {series.map((point,i) => <g key={point.date}>
        {i>0 && point.month===series[i-1].month+1 && <line x1={x(series[i-1].month)} y1={y(series[i-1].rate)} x2={x(point.month)} y2={y(point.rate)} stroke="#89b4fa" strokeWidth="3"/>}
        <circle cx={x(point.month)} cy={y(point.rate)} r="5" fill="#89b4fa"><title>{'2026-'+point.date+' · '+dollar(point.rate)}</title></circle>
      </g>)}
    </svg>
    <details><summary>Tarieven en bronnen per maand</summary><ul>{series.map(point => <li key={point.date}><a href={point.url} target="_blank" rel="noreferrer">{'2026-'+point.date}</a> · {dollar(point.rate)}</li>)}</ul></details>
  </section>;
}