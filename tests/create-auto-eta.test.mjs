import {test} from 'node:test';
import assert from 'node:assert/strict';
import {containerValues,emptyContainerDraft,saveAndStartEta} from '../src/create-container.js';
test('the initial form passes optional transport data and preserves reference and voyage zeroes',()=>{
 const values=containerValues({...emptyContainerDraft,container_number:'oneu 1234567',bl_number:' 001234567 ',vessel:' ONE RECOMMENDATION ',voyage_number:'014w',discharge_port_code:'nlrtm'},'ONE');
 assert.equal(values.container_number,'ONEU1234567');assert.equal(values.bl_number,'001234567');
 assert.equal(values.voyage_number,'014W');assert.equal(values.discharge_port_code,'NLRTM');
 assert.equal(values.vessel,'ONE RECOMMENDATION');assert.equal(values.carrier_override,'ONE');
});
test('a successfully inserted container triggers one lookup immediately with its new ID',async()=>{
 const events=[];
 const result=await saveAndStartEta({values:{container_number:'ONEU1234567'},save:async v=>{events.push(['save',v.container_number]);return {id:'new'}},
  onSaved:id=>events.push(['stored',id]),lookup:async id=>{events.push(['lookup',id]);return {eta:'2027-01-10'}}});
 assert.deepEqual(events,[['save','ONEU1234567'],['stored','new'],['lookup','new']]);
 assert.equal(result.data.eta,'2027-01-10');
});
test('no provider contact after failed save; tracking failure does not roll back creation',async()=>{
 let called=0;
 const lookup=async()=>{called++;throw new Error('test provider unavailable')};
 await assert.rejects(saveAndStartEta({values:{},save:async()=>{throw new Error('duplicate');},lookup}),/duplicate/);
 assert.equal(called,0);
 const result=await saveAndStartEta({values:{},save:async()=>({id:'committed'}),lookup});
 assert.equal(result.id,'committed');assert.equal(result.data,null);assert.match(result.error.message,/provider unavailable/);
 assert.equal(called,1);
});
