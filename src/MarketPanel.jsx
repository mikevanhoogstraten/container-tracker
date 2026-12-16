import React,{useState,useLayoutEffect,useRef} from 'react';
import {createPortal} from 'react-dom';
import css from './market.css?inline';
import {monthRange,comparePrices} from './price-trends.js';
const palette=['#cba6f7','#89dceb','#fab387','#a6e3a1','#f5c2e7'];
const month=d=>'jan feb mrt apr mei jun jul aug sep okt nov dec'.split(' ')[+d.slice(5)-1]+' '+d.slice(0,4);
const fmt=(n,d=2)=>Number.isFinite(n)?n.toLocaleString('nl-NL',{minimumFractionDigits:d,maximumFractionDigits:d}):'—';
function change(n,pct=true){
 if(!Number.isFinite(n))return '—';
 return <b style={{color:n>0?'#f38ba8':n<0?'#a6e3a1':'inherit'}}>{n>0?'+':''}{fmt(n)}{pct?'%':''}</b>
}
export default function MarketPanel({title,section,meta,unit,groups,group,onGroup,route,series,last,quarter=false,freight=false,children}){
 const host=useRef(null),[root,setRoot]=useState(null);
 useLayoutEffect(()=>{const el=host.current;setRoot(el.shadowRoot||el.attachShadow({mode:'open'}))},[]);
 const [active,set]=useState([]),[base,choose]=useState(''),[span,period]=useState(12),[hover,point]=useState(null);
 const dates=monthRange('2025-01',last),all=dates.filter((_,i)=>!quarter||i%3===0);
 const label=d=>quarter?'Q'+Math.ceil(+d.slice(5)/3)+' '+d.slice(0,4):month(d);
 const end=all.at(-1),start=quarter&&base?all[Math.floor(dates.indexOf(base)/3)]:base;
 const ds=quarter?all:all.slice(-span),names=Object.keys(series),sel=names.filter(m=>active.includes(m));
 const color=m=>palette[names.indexOf(m)%5],get=(m,d)=>series[m][d],value=(m,d)=>get(m,d)?.price;
 const estimate=(m,d)=>get(m,d)?.label?.endsWith('raming');
 const nums=sel.flatMap(m=>ds.map(d=>value(m,d))).filter(Number.isFinite);
 const step=Math.max(1,Math.ceil((Math.max(...nums)-Math.min(...nums))/4/25)*25);
 const low=Math.floor(Math.min(...nums)/step)*step;
 const gap=Math.ceil((Math.max(...nums)-low)/4)||1;
 const x=i=>66+i*946/(ds.length-1),y=v=>247-(v-low)*49/gap;
 const marker=ds.indexOf(start),h=ds[hover];
 const amount=n=>fmt(n,freight||quarter?0:2);
 const reset=()=>{set([]);choose('');point(null)};
 return <div ref={host} style={{width:'100%',minWidth:0}}>{root&&createPortal(<>
 <style>{css}</style>
 <header><section><small>INKOOP　 /　 {section}</small><h1>{title}</h1></section><div className="meta">{meta}</div></header>
 <div className="row controls"><div className="toggle">{groups.map(g=><button key={g} aria-pressed={g===group} className={g===group?'on':''} onClick={()=>{if(g!==group){reset();period(12);onGroup(g)}}}>{g}</button>)}</div>{route}
 <label>{freight?'Laatste boeking':'Laatste inkoopmaand'}<select value={base} onChange={e=>{let v=e.target.value;choose(v);if(v&&v<ds[0])period(1000)}}><option value="">Kies maand</option>{dates.slice().reverse().map(d=><option key={d} value={d}>{month(d)}</option>)}</select></label>
 <button className="plain" onClick={reset}>Wis selectie</button></div>
 <div className="cards" style={{'--count':Math.min(5,Math.max(3,names.length))}}>{names.map(m=>{
 const on=sel.includes(m);return <button key={m} style={{'--c':color(m)}} aria-pressed={on} onClick={()=>set(on?sel.filter(k=>k!==m):[...sel,m])}>
 <div className="row"><b style={{color:color(m)}}>{m}</b><span className="tick">{on?'✓':''}</span></div>
 <div className="price">{freight?'$ ':''}{amount(value(m,end))}</div>
 <small>{start?<>{change(comparePrices(series[m],start,end).change)}　vs. {label(start)}</>:unit}</small>
 {freight&&<div><small>{get(m,end)?.label||'Geen notering'}</small></div>}</button>})}</div>
 <div className="panel"><div className="row"><section><strong>{freight?'Vrachtprijs per container':'Prijsverloop'}</strong>
 <div id="legend">{sel.map(m=><span key={m} style={{color:color(m)}}>● {m}　</span>)}<small>{unit}{freight?'　┄┄ Raming':''}</small></div></section>
 {!quarter&&<div className="toggle">{[6,12,1000].map(n=><button key={n} className={span===n?'on':''} onClick={()=>{period(n);point(null)}}>{n===1000?'Alles':n+' mnd'}</button>)}</div>}</div>
 {!nums.length?<p className="empty">{sel.length?'Geen prijzen in deze periode.':'Kies hierboven één of meer '+(freight?'containermaten':'materialen')+' om prijzen te vergelijken.'}</p>:
 <div className="scroll"><div id="chart"><svg viewBox="0 0 1040 292" fill="none" fontSize="13" textAnchor="middle" onPointerLeave={()=>point(null)} onPointerMove={e=>{const r=e.currentTarget.getBoundingClientRect();point(Math.max(0,Math.min(ds.length-1,Math.round(((e.clientX-r.left)*1040/r.width-66)*(ds.length-1)/946))))}}>
 {[0,1,2,3,4].map(j=><g key={j}><path stroke="#313244" d={'M66 '+(247-j*49)+'H1012'}/><text x="30" y={251-j*49} fill="#a6adc8">{fmt(low+j*gap,0)}</text></g>)}
 {ds.map((d,i)=>(ds.length<=12||i%2===0)&&<text key={d} x={x(i)} y="275" fill="#a6adc8">{quarter?label(d):month(d).slice(0,3)+(i===0||d.endsWith('01')?' ’'+d.slice(2,4):'')}</text>)}
 {marker>=0&&<g><path stroke="#fab387" strokeDasharray="5 5" d={'M'+x(marker)+' 30V247'}/><text x={Math.max(110,Math.min(940,x(marker)))} y="19" fill="#fab387">{freight?'Boeking':'Inkoop'} · {label(start)}</text></g>}
 {sel.map(m=>ds.map((d,i)=>{const v=value(m,d),prev=value(m,ds[i-1]);return Number.isFinite(v)&&<g key={m+d}>{Number.isFinite(prev)&&<line stroke={color(m)} strokeWidth="2.8" strokeDasharray={estimate(m,d)||estimate(m,ds[i-1])?'6 5':undefined} x1={x(i-1)} y1={y(prev)} x2={x(i)} y2={y(v)}/>}<circle cx={x(i)} cy={y(v)} r={d===start||d===end||d===h?5:3.3} fill={color(m)}/></g>}))}
 </svg>{h&&<div id="tip" style={{top:24,left:hover<ds.length/2?x(hover)/10.4+'%':undefined,right:hover>=ds.length/2?(1040-x(hover))/10.4+'%':undefined}}>{label(h)}{sel.map(m=><div key={m} style={{color:color(m)}}>{m} · {amount(value(m,h))} {get(m,h)?.label}</div>)}</div>}</div></div>}
 {start&&sel.length>0&&<div className="scroll"><table><thead><tr><th>{freight?'Container':'Materiaal'}</th><th>{label(start)}</th><th>{label(end)}</th><th>Verschil {unit.split(' ')[0]}</th><th>Verschil %</th></tr></thead><tbody>
 {sel.map(m=>{const {a,b,change:p}=comparePrices(series[m],start,end);return <tr key={m}><td style={{color:color(m)}}>● {m}</td><td>{amount(a)} {estimate(m,start)&&'(raming)'}</td><td>{amount(b)} {estimate(m,end)&&'(raming)'}</td><td>{change(p==null?null:b-a,false)}</td><td>{change(p)}</td></tr>})}</tbody></table></div>}
 </div>
 {freight&&sel.length>0&&<details><summary>Maandprijzen en onderbouwing</summary><div className="scroll"><table><tbody>{ds.slice().reverse().map(d=>sel.map(m=><tr key={m+d}><td>{month(d)}</td><td>{m}</td><td>{amount(value(m,d))}</td><td>{get(m,d)?.label}</td><td>{get(m,d)?.detail}</td></tr>))}</tbody></table></div></details>}
 <details><summary>Bronnen en berekening</summary>{children}</details>
 </>,root)}</div>
}
