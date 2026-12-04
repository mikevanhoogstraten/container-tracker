import {test} from 'node:test';
import assert from 'node:assert/strict';
import {deleteActiveContainer} from '../src/delete-container.js';

function fake(result){
 const calls=[];
 const query={delete(){calls.push(['delete']);return query},eq(...x){calls.push(['eq',...x]);return query},
 select(...x){calls.push(['select',...x]);return query},async maybeSingle(){return result;}};
 return {calls,db:{from(name){calls.push(['from',name]);return query}}};
}
test('only the exact active container is requested for deletion',async()=>{
 const {calls,db}=fake({data:{id:'one'},error:null});
 assert.equal(await deleteActiveContainer(db,'one'),'one');
 assert.deepEqual(calls,[['from','containers'],['delete'],['eq','id','one'],['eq','archived',false],['select','id']]);
});
test('blocked documents are never deleted or treated as a successful container delete',async()=>{
 const {db}=fake({data:null,error:{message:'tracker_container_has_documents'}});
 await assert.rejects(deleteActiveContainer(db,'one'),/nog documenten.*Details.*Archiveren/);
});
test('a missing or different returned row is not a successful deletion',async()=>{
 for(const data of [null,{id:'two'}]){
  const {db}=fake({data,error:null});
  await assert.rejects(deleteActiveContainer(db,'one'),/niet verwijderd/);
 }
});
test('a failed connection does not claim that no deletion occurred',async()=>{
 const {db}=fake({data:null,error:{message:'timeout'}});
 await assert.rejects(deleteActiveContainer(db,'one'),/niet worden bevestigd/);
});
