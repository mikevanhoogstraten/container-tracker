import test from 'node:test';
import assert from 'node:assert/strict';
import {createUnloadingMail,createUnloadingTxt,linkToUnloading,readUnloadingLink,outlookMailto,unloadingRows,validRecipients} from '../src/unloading-tools.js';
const id='c0000000-0000-4000-8000-000000000001';
const fixture={id,container_number:'DEMU1000001',unloading_date:'2027-01-15',total_cartons:1240,bl_number:'PRIVATE_BL',container_suppliers:[{supplier_name:'PRIVATE_SUPPLIER',article_lines:[
 {article_number:'001247',description:'Deksels',quantity:8400,unloading_instructions:'Geen bijzondere instructies.'},
 {article_number:'TRAY001',description:'Tray',order_number:'0004',quantity:4800,unloading_instructions:' '},
]}]};
const href='https://tracker.example/container-tracker/?private=1#wereldkaart';
const links=()=>linkToUnloading(href,id);
test('unloading link does not carry any session/query, only the UUID',()=>{
 const url=new URL(links());
 assert.equal(url.search,'');assert.equal(url.pathname,'/container-tracker/');
 assert.equal(readUnloadingLink(url.hash),id);
 assert.equal(readUnloadingLink('#losinstructies=DROP'),null);
});
test('TXT uses stored carton total, marks missing lines and preserves a real zero',()=>{
 const txt=createUnloadingTxt(fixture,new Date('2027-01-14T09:30:00Z'));
 assert.match(txt,/Totaal dozen +: 1\.240/);
 assert.match(txt,/CONCEPT - 1 van 2 artikelregels mist instructie/);
 assert.match(txt,/    > OPEN: Nog geen losinstructie ingevuld/);
 assert.match(txt,/Geen bijzondere instructies/);
 assert.equal(txt.replaceAll('\r\n','').includes('\n'),false);
 assert.match(createUnloadingTxt({...fixture,total_cartons:null}),/Totaal dozen +: Niet bekend/);
 assert.match(createUnloadingTxt({...fixture,total_cartons:0}),/Totaal dozen +: 0/);
});
test('mail includes one app link and real quantities; no BL, supplier or notes',()=>{
 const m=createUnloadingMail(fixture,{href,deadline:'2027-01-14T12:00'});
 assert.match(m.subject,/DEMU1000001.*15-01-2027/);
 assert.match(m.body,/14-01-2027 om 12:00/);
 assert.match(m.body,/001247.*8\.400 stuks/);
 assert.equal(m.body.match(/https:/g).length,1);
 assert.ok(m.body.includes(links()));
 assert.doesNotMatch(m.body,/PRIVATE_BL|PRIVATE_SUPPLIER/);
 assert.equal(unloadingRows(fixture).length,2);
});
test('Outlook handoff encodes recipients and never truncates a long mail',()=>{
 const m=createUnloadingMail(fixture,{href});
 assert.deepEqual(validRecipients([' a+rep@example.test ','A+REP@example.test','foo\r\nbar@example.test']),['a+rep@example.test']);
 const outlook=outlookMailto(['a+rep@example.test'],m.subject,m.body);
 assert.match(outlook,/^mailto:a%2Brep@example\.test\?subject=/);
 assert.equal(decodeURIComponent(outlook.split('&body=')[1]),m.body);
 assert.equal(outlookMailto([],m.subject,m.body),null);
 assert.equal(outlookMailto(['a@example.test'],m.subject,'x'.repeat(2200)),null);
});
test('TXT groups blocks by supplier, keeps multiline instructions together, and marks blanks',()=>{
 const multi={...fixture,container_suppliers:[
  {supplier_name:'Voorbeeld A',article_lines:[
   {article_number:'001247',order_number:'0004',description:'Deksels',quantity:8400,unloading_instructions:'1.000 stuks direct uitleveren.\r\n7.400 stuks op voorraad.'},
   {article_number:'TRAY001',description:'Tray',quantity:4800,unloading_instructions:' '},
  ]},
  {supplier_name:'Voorbeeld B',article_lines:[{article_number:'CUP002',quantity:null,unloading_instructions:'Geen bijzondere instructies.'}]},
  {supplier_name:'Lege groep',article_lines:[]},
 ]};
 const text=createUnloadingTxt(multi,new Date('2027-01-14T09:30:00Z'));
 const expected=[
  'VOORBEELD A','-'.repeat(56),'001247 | 8.400 stuks | Order 0004','Deksels',
  '    > 1.000 stuks direct uitleveren.','    > 7.400 stuks op voorraad.','','',
  'TRAY001 | 4.800 stuks','Tray','    > OPEN: Nog geen losinstructie ingevuld.','','',
  'VOORBEELD B','-'.repeat(56),'CUP002 | Aantal niet bekend','    > Geen bijzondere instructies.',
 ].join('\r\n');
 assert.ok(text.includes(expected));
 assert.doesNotMatch(text,/LEGE GROEP|PRIVATE_BL/);
});

test('TXT ends with the ASCII ship, crane and truck instead of the old text footer',()=>{
 const txt=createUnloadingTxt(fixture,new Date('2027-01-14T09:30:00Z'));
 assert.match(txt,/\+--X--X--X--X--X--X--X--X--X--X--\+/);
 assert.match(txt,/\|  ZNP  \|/);
 assert.match(txt,/\| \[\]  \\/);
 assert.match(txt,/EINDE LOSINSTRUCTIES\r\n$/);
 assert.doesNotMatch(txt,/Lege instructies zijn niet hetzelfde|K A D E|C0[1-4]/);
});
