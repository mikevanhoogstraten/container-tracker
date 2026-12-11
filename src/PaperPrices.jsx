import React, { useState } from 'react';

import EuwidPrices from './EuwidPrices.jsx';

const prices = [1190, 1180, 1150, 1130, 1090, 1110, 1120];
const source = 'https://www.metsagroup.com/globalassets/metsa-board/documents/investors/results/2026/q3/metsa-board-january-september-2026-results-presentation.pdf#page=31';
const quarter = i => 'Q' + (i % 4 + 1) + ' ' + (2025 + Math.floor(i / 4));
const x = i => 65 + i * 87;
const y = price => 30 + (1200 - price) * 1.4;

export default function PaperPrices() {
  const [month, setMonth] = useState('');
  const [show, setShow] = useState(false);
  const index = month ? (Number(month.slice(0, 4)) - 2025) * 4 + Math.floor((Number(month.slice(5)) - 1) / 3) : -1;
  const baseline = prices[index];
  return <section>
    <h1>Grondstofprijzen papier</h1>
    <EuwidPrices />
    <h2>Vouwkarton · Europa</h2>
    <p>Regionale commodityreferentie voor Europees folding boxboard (FBB), in €/ton.</p>
    <label><input type="checkbox" checked={show} onChange={event => setShow(event.target.checked)} /> FBB Europa</label>
    <label>Laatste inkoopmaand <input type="month" min="2025-01" value={month} onChange={event => setMonth(event.target.value)} /></label>
    {show && <>
      <svg viewBox="0 0 640 230" role="img" aria-label="Europese FBB-kwartaalprijzen in euro per ton" style={{width:'100%',maxWidth:880,color:'#cdd6f4'}}>
        {[1080,1100,1120,1140,1160,1180,1200].map(tick => <g key={tick}>
          <line x1="62" x2="592" y1={y(tick)} y2={y(tick)} stroke="#45475a" />
          <text x="54" y={y(tick)+4} textAnchor="end" fill="currentColor" fontSize="12">{tick}</text>
        </g>)}
        <polyline points={prices.map((p,i) => x(i)+','+y(p)).join(' ')} fill="none" stroke="#94e2d5" strokeWidth="3" />
        {prices.map((price,i) => <g key={i}>
          <line x1={x(i)-4} x2={x(i)+4} y1={y(price)} y2={y(price)} stroke="transparent" strokeWidth="22"><title>{quarter(i)} · circa € {price}/ton</title></line>
          {i === index && <circle cx={x(i)} cy={y(price)} r="5" fill="#fab387"><title>{quarter(i)} · circa € {price}/ton</title></circle>}
          <text x={x(i)} y="220" textAnchor="middle" fill="currentColor" fontSize="12">{quarter(i)}</text>
        </g>)}
      </svg>
      {month && <p>{baseline ? quarter(index)+' t.o.v. Q3 2026: circa € '+baseline+' → € 1.120/ton ('+((1120/baseline-1)*100).toLocaleString('nl-NL',{maximumFractionDigits:1,signDisplay:'exceptZero'})+'%).' : 'Voor deze inkoopmaand ontbreekt een kwartaalwaarde.'}</p>}
      <p>Kwartaalpunten uit de gepubliceerde grafiek, afgerond op € 10/ton. Laatste periode: Q3 2026.</p>
      <a href={source} target="_blank" rel="noreferrer">Metsä Board · bronfiguur op pagina 31 (Fastmarkets)</a>
    </>}

  </section>;
}
