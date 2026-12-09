import test from 'node:test';
import assert from 'node:assert/strict';
import {loaToday,loaStatus,loaFile,LOA_MAX_BYTES,sortLoas} from '../src/loa-documents.js';
test('uses Amsterdam calendar days and keeps the expiry date inclusive',()=>{
 const today=loaToday(new Date('2026-12-09T23:10:00Z'));
 assert.equal(today,'2026-12-10');
 assert.equal(loaStatus('2026-12-09',today),'expired');
 assert.equal(loaStatus('2026-12-10',today),'soon');
 assert.equal(loaStatus('2027-01-09',today),'soon');
 assert.equal(loaStatus('2027-01-10',today),'current');
});
test('upcoming expiry first; expired agreements are retained below active ones',()=>{
 const rows=[['expired1','2026-12-01'],['late','2027-02-01'],['expired2','2026-12-03'],['early','2026-12-11']]
 .map(([id,expires_on])=>({id,expires_on,carrier:'ONE'}));
 assert.deepEqual(sortLoas(rows,'2026-12-10').map(x=>x.id),['early','late','expired2','expired1']);
 assert.equal(rows[0].id,'expired1');
});
test('accepts DOCX for the editable template and PDF/DOCX for signed files',()=>{
 assert.equal(loaFile({name:'one.PDF',size:10}).contentType,'application/pdf');
 assert.equal(loaFile({name:'algemeen.docx',size:20},true).extension,'docx');
 assert.throws(()=>loaFile({name:'one.pdf',size:10},true),/Word/);
 assert.throws(()=>loaFile({name:'one.html',size:10}),/PDF/);
 assert.throws(()=>loaFile({name:'one.pdf',size:LOA_MAX_BYTES+1}),/15 MB/);
 assert.throws(()=>loaFile({name:'one.pdf',size:0}),/Kies/);
});
