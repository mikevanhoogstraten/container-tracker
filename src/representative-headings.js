const storageKey='tracker:representative-quote-id:v2';

export function nextRepresentativeHeading(quotes,storage,random=Math.random,previousId){
 if(!quotes.length)return null;
 let stored;
 try { stored=storage?.getItem(storageKey); } catch { /* Optional browser storage. */ }
 const last=quotes.findIndex(quote=>String(quote.id)===String(previousId??stored));
 const exclude=last!==-1&&quotes.length>1;
 const draw=Math.floor(random()*(quotes.length-(exclude?1:0)));
 const item=quotes[exclude&&draw>=last?draw+1:draw];
 try { storage?.setItem(storageKey,String(item.id)); } catch { /* Still show a heading. */ }
 return item;
}

export function representativeQuoteStorage(){
 try { return globalThis.sessionStorage; } catch { /* May be disabled. */ }
}
