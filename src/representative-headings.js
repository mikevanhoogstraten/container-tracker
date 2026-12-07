export const representativeHeadings=Object.freeze([
 "Kan je ff kijken wanneer iets binnen komt?",
 "Loopt deze container nog op schema?",
 "Gefeliciteerd, leuk voor je.",
 "Laat ons gewoon ons werk doen.",
 "Ik bel je even, want ik heb je net gemaild.",
 "Bevestiging volgt.",
 "Ik sta bij de klant voor de deur...",
 "De klant wilt weten wanneer iets binnen komt.",
 "Is de container al in de haven?",
 "Waar is de container?",
 "Is er al iets bekend?",
 "No.No.No. Listen ,listen, listen.",
 "Leeft Liao nog?",
 "Kan jij zien wanneer deze container binnen komt?"
]);
const storageKey='tracker:representative-heading-index:v1';

export function nextRepresentativeHeading(storage, random=Math.random){
 let stored;
 try { stored=storage?.getItem(storageKey); } catch { /* Optional browser storage. */ }
 const last=typeof stored==='string'&&/^\d+$/.test(stored)?Number(stored):-1;
 const index=Number.isInteger(last)&&last>=0&&last<representativeHeadings.length
  ?(last+1)%representativeHeadings.length
  :Math.floor(random()*representativeHeadings.length);
 try { storage?.setItem(storageKey,String(index)); } catch { /* Still show a heading. */ }
 return representativeHeadings[index];
}

let headingForPage;
export function representativeHeading(){
 if(headingForPage!==undefined)return headingForPage;
 let storage;
 try { storage=globalThis.sessionStorage; } catch { /* May be disabled by browser settings. */ }
 return headingForPage=nextRepresentativeHeading(storage);
}
