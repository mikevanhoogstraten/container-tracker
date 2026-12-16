import React,{useState} from 'react';
import MarketPanel from './MarketPanel.jsx';
import prices from './plastic-months.json';
export default function CommodityPrices(){
 const [kind,setKind]=useState('spot');
 const series=Object.fromEntries(Object.entries(prices.materials).map(([m,v])=>[m,Object.fromEntries(Object.entries(v[kind]).map(([date,p])=>[date,{...p,price:p.usd}]))]));
 const last=prices.asOf.slice(0,7);
 return <MarketPanel title="Grondstofprijzen kunststof" section="KUNSTSTOF" unit="USD / ton" meta={<>China · USD per ton<br/><small>Peildatum {prices.asOf} · <span className="tag">Laatste maand voorlopig</span></small></>} groups={['Spotmarkt','Beursfutures']} group={kind==='spot'?'Spotmarkt':'Beursfutures'} onGroup={g=>setKind(g==='Spotmarkt'?'spot':'futures')} series={series} last={last}>
 <p>PET is de Chinese bottle-grade benchmark. Er is geen aparte CPET-notering. Futures zijn geen leverancierscontracten.</p>
 <p>{kind==='spot'?'Spot: gemiddelde van beschikbare wekelijkse peilingen van 100ppi.':'Futures: gemiddelde dagelijkse slotkoers van het dominante beurscontract via Sina.'} Omrekening op de waarnemingsdatum met SAFE USD/CNY-middenkoers. Laatste maand is onvolledig; ontbrekende prijzen blijven leeg. Propyleen is beschikbaar vanaf juli 2025.</p>
 <p>Bronnen via AKShare: <a href={prices.sources.spot} target="_blank" rel="noreferrer">100ppi</a> · <a href={prices.sources.futures} target="_blank" rel="noreferrer">Sina Finance</a> · <a href={prices.sources.fx} target="_blank" rel="noreferrer">SAFE</a>. Historische momentopname, geen automatische updates of voorspellingen.</p>
 </MarketPanel>;
}
