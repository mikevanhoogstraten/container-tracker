import React,{useState} from 'react';
import PriceTrendChart from './PriceTrendChart.jsx';
import prices from './plastic-months.json';
export default function CommodityPrices(){
 const [kind,setKind]=useState('spot');
 const series=Object.fromEntries(Object.entries(prices.materials).map(([m,v])=>[m,Object.fromEntries(Object.entries(v[kind]).map(([date,p])=>[date,{...p,price:p.usd}]))]));
 const last=prices.asOf.slice(0,7);
 return <section><h1>Grondstofprijzen kunststof</h1><p>China · USD/ton · peildatum {prices.asOf}. PET betreft de Chinese bottle-grade PET-benchmark; geen afzonderlijke CPET-notering.</p>
 <label>Prijstype <select value={kind} onChange={e=>setKind(e.target.value)}><option value="spot">Spotmarkt</option><option value="futures">Beursfutures (geen leverancierscontract)</option></select></label>
 <PriceTrendChart key={kind} series={series} last={last} currency="$" partial/>
 <p>{kind==='spot'?'Spot: gemiddelde van beschikbare wekelijkse peilingen van 100ppi.':'Futures: gemiddelde dagelijkse slotkoers van het dominante beurscontract via Sina.'} Omrekening op de waarnemingsdatum met SAFE USD/CNY-middenkoers. Laatste maand is onvolledig; ontbrekende prijzen blijven leeg. Propyleen is beschikbaar vanaf juli 2025.</p>
 <p>Bronnen via AKShare: <a href={prices.sources.spot} target="_blank" rel="noreferrer">100ppi</a> · <a href={prices.sources.futures} target="_blank" rel="noreferrer">Sina Finance</a> · <a href={prices.sources.fx} target="_blank" rel="noreferrer">SAFE</a>. Historische momentopname, geen automatische updates of voorspellingen.</p>
 </section>;
}
