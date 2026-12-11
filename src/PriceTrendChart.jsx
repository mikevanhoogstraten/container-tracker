import React,{useState} from 'react';
import {monthRange,comparePrices,chartScale,lineSegments} from './price-trends.js';
import './price-trends.css';
const colors=['#fab387','#f9e2af','#a6e3a1','#94e2d5','#89b4fa','#cba6f7','#f5c2e7','#f38ba8','#74c7ec'];
const fmt=n=>n==null?'—':n.toLocaleString('nl-NL',{maximumFractionDigits:2});
export default function PriceTrendChart({series,last,currency,initial,partial=false}){
 const materials=Object.keys(series),months=monthRange('2025-01',last);
 const [selected,setSelected]=useState(initial||materials),[baseline,setBaseline]=useState(''),[hover,setHover]=useState(null);
 const active=materials.filter(m=>selected.includes(m));
 const {min,max,step}=chartScale(active.flatMap(m=>Object.values(series[m]).map(p=>p.price).filter(Number.isFinite)));
 const x=i=>70+i*(975-70)/Math.max(1,months.length-1),y=p=>24+304*(max-p)/(max-min);
 const ticks=Array.from({length:Math.round((max-min)/step)+1},(_,i)=>min+i*step);
 const price=p=>`${currency} ${fmt(p)}/ton`;
 const move=e=>{const box=e.currentTarget.getBoundingClientRect();const i=Math.max(0,Math.min(months.length-1,Math.round(((e.clientX-box.left)/box.width*1010-70)/(975-70)*(months.length-1))));setHover({month:months[i],x:e.clientX,y:e.clientY})};
 return <div className="price-trends">
 <div className="price-controls"><label>Laatste inkoopmaand <input type="month" min="2025-01" max={last} value={baseline} onChange={e=>setBaseline(e.target.value)}/></label>{baseline&&<button type="button" className="secondary" onClick={()=>setBaseline('')}>Wissen</button>}</div>
 <div className="price-materials">{materials.map((m,i)=><label key={m} style={{color:colors[i%colors.length]}}><input type="checkbox" checked={selected.includes(m)} onChange={()=>setSelected(v=>v.includes(m)?v.filter(x=>x!==m):[...v,m])}/>{m}</label>)}</div>
 {!active.length?<p>Selecteer minimaal één materiaal.</p>:<div className="price-chart-scroll"><svg viewBox="0 0 1010 390" role="img" aria-label="Historische maandprijzen per ton" onMouseMove={move} onMouseLeave={()=>setHover(null)}>
 {ticks.map(t=><g key={t}><line x1="70" x2="975" y1={y(t)} y2={y(t)} stroke="#45475a"/><text x="61" y={y(t)+4} textAnchor="end" fill="currentColor" fontSize="12">{fmt(t)}</text></g>)}
 {months.map((m,i)=><text key={m} x={x(i)} y="352" transform={`rotate(-45 ${x(i)} 352)`} textAnchor="end" fontSize="11" fill="currentColor">{m}</text>)}
 {baseline&&months.includes(baseline)&&<line x1={x(months.indexOf(baseline))} x2={x(months.indexOf(baseline))} y1="24" y2="328" stroke="#fab387" strokeDasharray="5 5"/>}
 {active.map(m=>{const color=colors[materials.indexOf(m)%colors.length],s=series[m];return <g key={m}>{lineSegments(months,s).map(seg=>seg.length===1?<circle key={seg[0]} cx={x(months.indexOf(seg[0]))} cy={y(s[seg[0]].price)} r="3" fill={color}/>:<polyline key={seg[0]} points={seg.map(d=>`${x(months.indexOf(d))},${y(s[d].price)}`).join(' ')} fill="none" stroke={color} strokeWidth="2.5"/>)}{baseline&&s[baseline]&&months.includes(baseline)&&<circle cx={x(months.indexOf(baseline))} cy={y(s[baseline].price)} r="5" fill={color} stroke="#1e1e2e"/>}{hover&&s[hover.month]&&<circle cx={x(months.indexOf(hover.month))} cy={y(s[hover.month].price)} r="4" fill={color}/>}</g>})}
 </svg></div>}
 {hover&&<div className="price-tooltip" style={{left:Math.min(hover.x+12,Math.max(8,window.innerWidth-275)),top:Math.min(hover.y+12,window.innerHeight-180)}}><strong>{hover.month}</strong>{active.map(m=><div key={m}>{m}: {series[m][hover.month]?price(series[m][hover.month].price)+(series[m][hover.month].count?' ('+series[m][hover.month].count+' peilingen)':''):'—'}</div>)}</div>}
 {baseline&&active.length>0&&<div className="price-chart-scroll"><table><thead><tr><th>Materiaal</th><th>{baseline}</th><th>{last}{partial?' (voorlopig)':''}</th><th>Verschil</th></tr></thead><tbody>{active.map(m=>{const {a,b,change}=comparePrices(series[m],baseline,last);return <tr key={m}><td>{m}</td><td>{a==null?'—':price(a)}</td><td>{b==null?'—':price(b)}</td><td>{change==null?'Geen vergelijkbare waarde':`${change>0?'+':''}${fmt(change)}%`}</td></tr>})}</tbody></table></div>}
 </div>;
}
