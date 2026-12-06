import {test} from 'node:test';
import assert from 'node:assert/strict';
import {articleMatches,formatSearchQuantity} from '../src/article-search.js';
test('uses Dutch quantity labels without hiding zero or rounding a decimal to an integer',()=>{
 assert.equal(formatSearchQuantity('50000'),'50.000 stuks');
 assert.equal(formatSearchQuantity(1),'1 stuk');
 assert.equal(formatSearchQuantity(0),'0 stuks');
 assert.equal(formatSearchQuantity('1200.50'),'1.200,5 stuks');
 for(const unknown of [null,undefined,'',' ',false,'abc',-1])assert.equal(formatSearchQuantity(unknown),'Aantal onbekend');
});
test('preserves counts for matching article rows in each individual container',()=>{
 const make=(n,quantity,eta)=>({container_number:n,eta,container_suppliers:[{article_lines:[{article_number:'00123',quantity},{article_number:'00999',quantity:91}]}]});
 const rows=articleMatches([make('CT2',28,'2027-01-03'),make('CT1',10000,'2027-01-02')],'00123');
 assert.deepEqual(rows.map(({container,items})=>[container.container_number,...items.map(x=>formatSearchQuantity(x.quantity))]),[['CT1','10.000 stuks'],['CT2','28 stuks']]);
});
