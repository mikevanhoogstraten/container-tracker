import React from 'react';
import {Box} from 'lucide-react';
const logos=import.meta.glob('./assets/carriers/*.png',{query:'?no-inline',import:'default',eager:true});

export default function CarrierBrand({identity}) {
  if(!identity)return <span aria-label="Rederij onbekend">—</span>;
  const src=logos[`./assets/carriers/${identity.key}.png`];
  return <span className="tracker-carrier-brand">
    {src&&<img key={src} src={src} alt="" decoding="async" onError={e=>{e.currentTarget.hidden=true}}/>}
    <span>{identity.name}</span>
  </span>;
}


export function CarrierCardMark({identity}){
  const src=logos[`./assets/carriers/${identity?.key}.png`];
  return <span className="tracker-card-icon tracker-card-carrier-mark" aria-hidden="true">
    {src&&<img key={src} src={src} alt="" decoding="async" onError={e=>{e.currentTarget.hidden=true}}/>}
    <Box size={17}/>
  </span>;
}
