import {useSyncExternalStore} from 'react';

// Matches the existing breakpoint for the mobile navigation.
const desktop=()=>window.matchMedia('(min-width: 761px)');
function subscribe(listener){
 const query=desktop();
 query.addEventListener('change',listener);
 return ()=>query.removeEventListener('change',listener);
}
export function useDesktopLayout(){
 return useSyncExternalStore(subscribe,()=>desktop().matches,()=>false);
}
