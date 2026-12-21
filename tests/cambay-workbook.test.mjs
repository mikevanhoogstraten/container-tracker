import assert from 'node:assert/strict';
import test from 'node:test';
import ExcelJS from 'exceljs';
import {createCambayWorkbook,exportDate} from '../src/cambay-workbook.js';

test('XLSX preserves text order and item IDs, numbers, dates and unavailable fields',async()=>{
 const rows=[
  {container_number:'DEMU1000001',eta:'2027-01-08',order_number:'00038142',article_number:'001247',description:'=1+1',quantity:18000},
  {container_number:'DEMU1000001',eta:'2027-01-08',order_number:'00038152',article_number:'AB123',description:'Food tray',quantity:9600},
  {container_number:'DEMU1000002',eta:null,order_number:null,article_number:'001247',description:'Lid & base',quantity:0.25}
 ];
 const book=new ExcelJS.Workbook();
 await book.xlsx.load(await createCambayWorkbook(rows,new Date('2027-01-07T23:15:00Z')));
 const s=book.getWorksheet('In transit');
 assert.equal(exportDate(new Date('2027-01-07T23:15:00Z')),'2027-01-08');
 assert.equal(s.getCell('B3').value,'Export date: 2027-01-08 (Europe/Amsterdam)');
 assert.equal(s.getCell('D8').value,'00038142');assert.equal(s.getCell('E8').value,'001247');
 assert.equal(s.getCell('F8').value,'=1+1');assert.equal(s.getCell('G8').value,18000);
 assert.equal(s.getCell('C8').value.toISOString(),'2027-01-08T00:00:00.000Z');
 assert.equal(s.getCell('C10').value,null);assert.equal(s.getCell('D10').value,null);
 assert.equal(s.getCell('G10').value,0.25);
 assert.equal(s.getCell('D10').fill.fgColor.argb,'FFFFF2D3');
 assert.equal(s.views[0].ySplit,7);assert.equal(s.autoFilter,'B7:G10');
});
