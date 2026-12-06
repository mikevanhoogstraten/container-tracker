export function isInstalledIphoneApp(nav, win) {
 return /\biPhone\b/i.test(nav.userAgent||'') &&
  (nav.standalone===true || win.matchMedia?.('(display-mode: standalone)').matches===true);
}

export function watchIphoneResume(doc, win, refresh, now=Date.now) {
 if(!isInstalledIphoneApp(win.navigator,win))return ()=>{};
 let away=doc.visibilityState==='hidden',lastReturn=-Infinity;
 function onReturn(restored=false){
  if(doc.visibilityState!=='visible'||(!away&&!restored))return;
  // iOS may deliver both a foreground event and a persisted pageshow.
  if(restored&&!away&&now()-lastReturn<500)return;
  away=false;
  lastReturn=now();
  refresh();
 }
 const visibility=()=>{if(doc.visibilityState==='hidden')away=true;else onReturn();};
 const onBlur=()=>{away=true;};
 const onFocus=()=>onReturn();
 const onPageShow=event=>{if(event.persisted)onReturn(true);};
 doc.addEventListener('visibilitychange',visibility);
 win.addEventListener('blur',onBlur);
 win.addEventListener('focus',onFocus);
 win.addEventListener('pageshow',onPageShow);
 return ()=>{
  doc.removeEventListener('visibilitychange',visibility);
  win.removeEventListener('blur',onBlur);
  win.removeEventListener('focus',onFocus);
  win.removeEventListener('pageshow',onPageShow);
 };
}
