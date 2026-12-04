import {test} from 'node:test';
import assert from 'node:assert/strict';
import {articleMatches} from '../src/article-search.js';

const row=(id,eta,{archived=false,number='P4900',unloading_date=null}={})=>({
 id,container_number:'DEMO000000'+id,eta,unloading_date,archived,bl_number:'BL-'+id,vessel:'Testschip',
 container_suppliers:[{article_lines:[{article_number:number,description:'Kraft bowls',order_number:'ORDER-'+id}]}]
});
test('search accepts only article number and prioritizes ETA over unloading date',()=>{
 const rows=[row('2','2026-12-18'),row('3',null),row('1','2026-12-10',{unloading_date:'2027-01-21'}),row('4','2026-11-25',{archived:true}),row('5','2026-12-08',{number:'1950005'})];
 assert.deepEqual(articleMatches(rows,'  p49 ').map(x=>x.container.id),['1','2','3']);
 for(const other of ['DEMO0000001','BL-1','Kraft bowls','Testschip','ORDER-1',''])assert.deepEqual(articleMatches(rows,other),[]);
});
