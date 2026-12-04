export const THEME_KEY='container-tracker-theme';

export function readTheme(storage){
 try{return storage.getItem(THEME_KEY)==='dark'?'dark':'light'}
 catch{return 'light'}
}

export function applyTheme(theme,{root,storage}){
 const value=theme==='dark'?'dark':'light';
 root.dataset.theme=value;
 try{storage.setItem(THEME_KEY,value)}catch{/* The setting still applies in this tab. */}
 return value;
}
