import React from 'react';
import PriceTrendChart from './PriceTrendChart.jsx';
import prices from './euwid-months.json';
export default function EuwidPrices(){
 const last=Object.keys(prices.GC2).sort().at(-1);
 return <section><h2>EUWID · Duitsland</h2><p>Regionale marktprijzen in €/ton, midden van de gepubliceerde bandbreedte. Maandgegevens vanaf januari 2025 tot en met november 2026. Geen voorspellingen.</p>
 <PriceTrendChart series={prices} last={last} currency="€" initial={['GC2','Testliner 3','Wellenstoff']}/>
 <details><summary>Bronnen en gegevens</summary><p>EUWID Price Watch Germany via EMPHA; de prijs is het midden van de gepubliceerde bandbreedte. Eerdere maanden kunnen afkomstig zijn uit de vergelijkingskolom in een later rapport. De Duitse markt is een regionale referentie, geen wereldgemiddelde.</p>
 <ul>{Object.entries(prices.GC2).map(([m,p])=><li key={m}><a href={p.source} target="_blank" rel="noreferrer">{m} · EUWID prijsrapport</a></li>)}</ul><a href="https://empha.eu/members-only/euwid-statistics/" target="_blank" rel="noreferrer">EMPHA maandarchief</a><p>Historische momentopname; automatische maandupdates zijn nog niet ingericht.</p></details>
 </section>;
}
