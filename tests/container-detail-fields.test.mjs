import test from 'node:test';
import assert from 'node:assert/strict';
import {isCambaySupplier,parseCartonTotal} from '../src/container-detail-fields.js';

test('dozenaantal houdt leeg en nul apart en accepteert alleen hele getallen',()=>{
  assert.equal(parseCartonTotal(' '),null);
  assert.equal(parseCartonTotal('0'),0);
  assert.equal(parseCartonTotal(' 02400 '),2400);
  for(const s of ['-2','0.5','2.400','2e3','2147483648'])assert.throws(()=>parseCartonTotal(s));
});

test('factuurreferentie alleen bij de bekende Cambay-naam',()=>{
  for(const s of ['Cambay',' Cambay Technopack PVT Ltd ','cambay'])assert.equal(isCambaySupplier(s),true);
  for(const s of ['Other Cambay Co.','Realpack','',null])assert.equal(isCambaySupplier(s),false);
});
