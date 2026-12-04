import React,{useState} from 'react';
import {Moon,Sun} from 'lucide-react';
import {applyTheme} from './theme.js';

export default function ThemeFooter({login=false}){
 const [dark,setDark]=useState(()=>document.documentElement.dataset.theme==='dark');
 function toggle(){
  const theme=applyTheme(dark?'light':'dark',{
   root:document.documentElement,storage:{setItem:(key,value)=>window.localStorage.setItem(key,value)}
  });
  setDark(theme==='dark');
 }
 return <footer className={'tracker-theme-footer'+(login?' tracker-theme-footer-login':'')}>
  <span>Container Tracker · Inkoop en logistiek</span>
  <button type="button" className="secondary tracker-theme-switch" role="switch" aria-checked={dark} aria-label="Donkere modus" onClick={toggle}>
   {dark?<Moon size={16} aria-hidden="true"/>:<Sun size={16} aria-hidden="true"/>}
   <span>{dark?'Donker':'Licht'}</span><span className="tracker-theme-track" aria-hidden="true"/>
  </button>
 </footer>;
}
