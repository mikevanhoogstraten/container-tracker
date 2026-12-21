const header="                                                     /\\\n                                           ___       ||\n                 +-----------+-----------+-----------+||       _\n                 | . . . . . | . . . . . | . . . . . |||     _|_|_\n      +----------+-----------+-----------+-----------++|    /_[]__\\\n      |  =====   |  =   =    |  ====     |  : : : :  ||    | [] [] |\n      |     =    |  ==  =    |  =   =    |  : : : :  ||____|_______|\n      |    =     |  = = =    |  ====     |  : : : :  ||             \\\n      |   =      |  =  ==    |  =        |  : : : :  ||              \\\n      |  =====   |  =   =    |  =        |  : : : :  ||               |\n  ____+----------+-----------+-----------+-----------++_______________|\n  \\                                                                   /\n   \\________________________________________________________________/\n       ~~  ~~~~  ~~   ~~~~~   ~~   ~~~~   ~~   ~~~~~   ~~   ~~~~\n\n                    Z N P   L O S I N S T R U C T I E S\n============================================================================";
const footer="                                    +--X--X--X--X--X--X--X--X--X--X--+\n                         _|_        ||         |                   ||\n                        |:::|       ||         J                   ||\n                      +-------+     ||       /   \\                 ||\n     +------+------+  | [] [] |     ||     +-------+               ||\n     |:::::|:::::|    +-------+     ||     |  ZNP  |               ||\n     +------+------+  | [] [] |     ||     +-------+               ||\n     |:::::|:::::|    |       |     ||                     _____   ||\n  ___+------+------+__|_______|_    ||                    | []  \\_ ||\n  \\   o   o   o   o     [ZNP]  /    ||  __________________|      _| ||\n   \\__________________________/     || |__________________|_______| ||\n  ~~~~~  ~~~~~  ~~~~~  ~~~~~        ||    O O              O    O   ||\n  ~~~~  ~~~~  ~~~~  ~~~~~     o=====||================================||==\n                                  |____________________________________|\n\n                         EINDE LOSINSTRUCTIES";
const formatter=new Intl.NumberFormat('nl-NL',{maximumFractionDigits:8});
const stamp=new Intl.DateTimeFormat('nl-NL',{timeZone:'Europe/Amsterdam',dateStyle:'short',timeStyle:'short'});
const idPattern=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const mailAddress=/^[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9.-]+\.[A-Z]{2,63}$/i;
const line=value=>String(value??'').replace(/[\r\n\x00-\x1f]+/g,' ').trim();
const nl=value=>String(value??'').replace(/\r\n?/g,'\n');
const crlf=value=>nl(value).replace(/\n/g,'\r\n');
const date=value=>/^\d{4}-\d{2}-\d{2}$/.test(value??'')?value.split('-').reverse().join('-'):'Niet bekend';
const count=value=>value==null||String(value).trim()===''||!Number.isFinite(Number(value))?'Niet bekend':formatter.format(Number(value));

export function readUnloadingLink(hash){
 const key='#losinstructies=';
 const value=typeof hash==='string'&&hash.startsWith(key)?hash.slice(key.length):'';
 return idPattern.test(value)?value.toLowerCase():null;
}

export function linkToUnloading(href,id){
 if(!idPattern.test(id))return '';
 const clean=new URL(href);
 if(!['https:','http:'].includes(clean.protocol))return '';
 clean.search='';clean.hash='losinstructies='+id.toLowerCase();
 return clean.href;
}

function unloadingArticle(a){
 return {
  sku:line(a.article_number)||'Zonder artikelnummer',
  description:line(a.description), order:line(a.order_number),
  quantity:count(a.quantity), note:nl(a.unloading_instructions).trim()
 };
}

export function unloadingRows(container){
 return (container?.container_suppliers||[]).flatMap(s=>(s.article_lines||[]).map(unloadingArticle));
}

function articleBlocksBySupplier(container){
 return (container.container_suppliers||[]).flatMap(s=>{
  const articles=(s.article_lines||[]).map(unloadingArticle);
  if(!articles.length)return [];
  const heading=(line(s.supplier_name)||'Leverancier onbekend').toLocaleUpperCase('nl-NL');
  const blocks=articles.map(a=>{
   const noteLines=a.note.split('\n');
   return [
    [a.sku,a.quantity==='Niet bekend'?'Aantal niet bekend':a.quantity+' stuks',a.order?'Order '+a.order:''].filter(Boolean).join(' | '),
    ...(a.description?[a.description]:[]),
    ...(a.note
     ? noteLines.map(text=>text.trim()?'    > '+text:'')
     : ['    > OPEN: Nog geen losinstructie ingevuld.']),
   ].join('\n');
  });
  return [[heading,'-'.repeat(56),blocks.join('\n\n\n')].join('\n')];
 }).join('\n\n\n');
}

export function createUnloadingTxt(container, now=new Date()){
 const articles=unloadingRows(container), open=articles.filter(a=>!a.note).length;
 const status=!articles.length?'CONCEPT - geen artikelregels':
  open?'CONCEPT - '+open+' van '+articles.length+(articles.length===1?' artikelregel':' artikelregels')+(open===1?' mist instructie':' missen instructies'):
  'Alle artikelregels ingevuld';
 return crlf([
  header,'','Container       : '+(line(container.container_number)||'Niet bekend'),
  'Totaal dozen    : '+count(container.total_cartons),
  'Lossen gepland  : '+date(container.unloading_date),
  'Uitdraai        : '+stamp.format(now)+' (Nederlandse tijd)',
  'Status          : '+status,'',articleBlocksBySupplier(container),'',
  footer,''
 ].join('\n'));
}

export function createUnloadingMail(container,{href,deadline=''}={}){
 const label=line(container.container_number)||'Onbekend';
 const unload=date(container.unloading_date);
 const timing=unload==='Niet bekend'?'De losdatum is nog niet bekend.':'Container '+label+' staat gepland om te lossen op '+unload+'.';
 const [day,hour]=deadline.split('T');
 const due=date(day)!=='Niet bekend'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(hour??'')?' uiterlijk '+date(day)+' om '+hour+' uur':'';
 const body=[
  'Hoi allemaal,','',timing,
  'Willen jullie'+due+' per artikel aangeven wat we bij het lossen moeten doen?','',
  ...unloadingRows(container).map(a=>[
   a.sku,a.description,a.quantity==='Niet bekend'?'Aantal niet bekend':a.quantity+' stuks',a.order?'Order '+a.order:''
  ].filter(Boolean).join(' | ')),
  '','Zijn er geen bijzonderheden? Vul dan "Geen bijzondere instructies" in. Controleer ook wat al ingevuld is.','',
  'Open de container en vul de losinstructies in:',
  linkToUnloading(href,container.id),'','Bedankt,','Inkoop'
 ].join('\n');
 return {subject:'Losinstructies gevraagd | '+label+(unload==='Niet bekend'?'':' | Lossen '+unload),body:crlf(body)};
}

export function validRecipients(values){
 return [...new Set((Array.isArray(values)?values:[]).filter(v=>typeof v==='string').map(v=>v.trim().toLowerCase()).filter(v=>mailAddress.test(v)))];
}

export function outlookMailto(recipients,subject,body,max=1800){
 const to=validRecipients(recipients);
 if(!to.length)return null;
 try{
  const path=to.map(address=>encodeURIComponent(address).replace(/%40/g,'@')).join(',');
  const url='mailto:'+path+'?subject='+encodeURIComponent(line(subject))+'&body='+encodeURIComponent(body);
  return url.length<=max?url:null;
 }catch{return null;}
}
