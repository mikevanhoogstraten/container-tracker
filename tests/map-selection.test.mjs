import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {aisLoadPlan} from '../src/map-selection.js';
const ids=['ship-a','ship-b'];
test('opening via dashboard reads cache and refreshes the selected ship only on any device',()=>{
 for(const autoRefresh of [false,true])assert.deepEqual(aisLoadPlan(ids,{selectedId:'ship-a',focusNew:true,autoRefresh}),[{mode:'cached_positions',ids},{mode:'refresh',ids:['ship-a']}]);
});
test('unknown or already handled focus never refreshes other ships',()=>{
 for(const selectedId of ['ship-a','missing'])assert.deepEqual(aisLoadPlan(ids,{selectedId,focusNew:selectedId==='missing',autoRefresh:true}),[{mode:'cached_positions',ids}]);
});
test('normal desktop opening is cache-only; mobile and explicit full refresh are unchanged',()=>{
 assert.deepEqual(aisLoadPlan(ids),[{mode:'cached_positions',ids}]);
 assert.deepEqual(aisLoadPlan(ids,{autoRefresh:true}),[{mode:'refresh',ids}]);
 assert.deepEqual(aisLoadPlan(ids,{manual:true,selectedId:'ship-a'}),[{mode:'refresh',ids}]);
});
