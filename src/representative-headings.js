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
 "Kan jij zien wanneer deze container binnen komt?",
 "Ik ben bezig met een nieuw concept.",
 "Liliana, listen to me.",
 "Dat is tijdens mijn vakantie gedaan.",
 "Kunnen we er een klap op geven?",
 "Vertrouwen is goed, controleren is beter.",
 "Kan de boot niet wat sneller varen?",
 "Hoe snel kunnen ze leveren?",
 "Het heeft haast.",
 "Levertijd: Z.S.M.",
 "Clichékosten N.V.T.",
 "Zodra binnen, JW bellen.",
 "Heb je de eenheden gecheckt?",
 "Kwaliteit : ZNPBOARD",
 "Zijn ze open in India, of hebben ze weer een feestdag?",
 "We moeten beter sourcen.",
 "oohhh, eeeenig.",
 "Nee, nee, nee. Dat kan niet.",
 "Dat kan niet, klant zegt dat containerprijzen dalen.",
 "Dit keer niet afraffelen hé.",
 "Weltrusten....",
 "Hoe heet ze....",
 "Jongens, de reutel.",
 "Onthoud, hij ziet alles.",
 "Wie niet steelt of erft, moeten werken tot íe sterft."
]);
const storageKey='tracker:representative-heading-index:v1';

export function nextRepresentativeHeading(storage, random=Math.random, previousHeading){
 let stored;
 try { stored=storage?.getItem(storageKey); } catch { /* Optional browser storage. */ }
 const last=previousHeading!==undefined?representativeHeadings.indexOf(previousHeading):
  typeof stored==='string'&&/^\d+$/.test(stored)?Number(stored):-1;
 const size=representativeHeadings.length;
 const hasLast=Number.isInteger(last)&&last>=0&&last<size;
 const draw=Math.floor(random()*(size-(hasLast?1:0)));
 // Skip the previous entry without biasing the remaining choices.
 const index=hasLast&&draw>=last?draw+1:draw;
 try { storage?.setItem(storageKey,String(index)); } catch { /* Still show a heading. */ }
 return representativeHeadings[index];
}

let headingForPage;
export function representativeHeading(advance=false){
 if(!advance&&headingForPage!==undefined)return headingForPage;
 let storage;
 try { storage=globalThis.sessionStorage; } catch { /* May be disabled by browser settings. */ }
 return headingForPage=nextRepresentativeHeading(storage,Math.random,headingForPage);
}
