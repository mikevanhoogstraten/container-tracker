import React, { useState } from 'react';

import MarketPanel from './MarketPanel.jsx';
import eu from './euwid-months.json';
const prices = [1190, 1180, 1150, 1130, 1090, 1110, 1120];
const source = 'https://www.metsagroup.com/globalassets/metsa-board/documents/investors/results/2026/q3/metsa-board-january-september-2026-results-presentation.pdf#page=31';

const groups={Liners:['Brown kraftliner','White-top kraftliner','Testliner 2','Testliner 3','White-top testliner'],Fluting:['Semi-chemical fluting','Wellenstoff'],'GC2 / GD2':['GC2','GD2'],'FBB Europa':['FBB Europa']};
const fbb=Object.fromEntries(prices.map((price,i)=>[(2025+Math.floor(i/4))+'-'+String(1+i%4*3).padStart(2,'0'),{price}]));
export default function PaperPrices(){
 const [group,set]=useState('Liners'),q=group==='FBB Europa';
 const series=Object.fromEntries(groups[group].map(m=>[m,q?fbb:eu[m]]));
 return <MarketPanel title="Grondstofprijzen papier" section="PAPIER" unit="EUR / ton" meta={q?<>Europa · EUR per ton<br/><small>FBB · t/m Q3 2026 · afgerond</small></>:<>Duitsland · EUR per ton<br/><small>EUWID · t/m november 2026</small></>} groups={Object.keys(groups)} group={group} onGroup={set} series={series} quarter={q} last={q?'2026-09':Object.keys(eu.GC2).sort().at(-1)}>
 <p>Europese FBB-referentie per kwartaal, afgerond op € 10 per ton. De inkoopmaand bepaalt het kwartaal. <a href={source} target="_blank" rel="noreferrer">Metsä Board · Fastmarkets p. 31</a></p>
 <p>EUWID Price Watch Germany via EMPHA; de prijs is het midden van de gepubliceerde bandbreedte. Eerdere maanden kunnen afkomstig zijn uit de vergelijkingskolom in een later rapport. De Duitse markt is een regionale referentie, geen wereldgemiddelde.</p>
 <ul>{Object.entries(eu.GC2).map(([m,p])=><li key={m}><a href={p.source} target="_blank" rel="noreferrer">{m} · EUWID prijsrapport</a></li>)}</ul><a href="https://empha.eu/members-only/euwid-statistics/" target="_blank" rel="noreferrer">EMPHA maandarchief</a><p>Historische momentopname; automatische maandupdates zijn nog niet ingericht.</p></MarketPanel>;}