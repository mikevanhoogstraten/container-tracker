import {test} from 'node:test';
import assert from 'node:assert/strict';
import {carrierBrand} from '../src/carrier-brand.js';
const names={OOCL:'OOCL',HMM:'HMM',ONE:'ONE (Ocean Network Express)','SCAC:SCIU':'SCI'};
const scacs={OOLU:'OOCL',HDMU:'HMM',ONEY:'ONE',SCIU:'SCAC:SCIU'};
const snapshot={carrier_code:'OOLU',carrier:'Orient Overseas Container Line'};
test('matches confirmed SCAC to carrier branding',()=>{
  assert.deepEqual(carrierBrand({tracking_snapshot:snapshot},names,scacs),{key:'OOCL',name:'OOCL'});
  assert.deepEqual(carrierBrand({tracking_snapshot:{carrier:'Orient Overseas Container Line'}},names,scacs),{key:'OOCL',name:'Orient Overseas Container Line'});
});
test('explicit choice wins over older provider or container owner',()=>{
  assert.deepEqual(carrierBrand({container_number:'ONEU1234567',carrier_override:'HMM',tracking_snapshot:snapshot},names,scacs),{key:'HMM',name:'HMM'});
  assert.deepEqual(carrierBrand({carrier_override:'SCAC:SCIU'},names,scacs),{key:'SCIU',name:'SCI'});
});
test('unverified owner prefixes are not used; unknown carriers are text only',()=>{
  assert.equal(carrierBrand({container_number:'OOLU1234567'},names,scacs),null);
  assert.deepEqual(carrierBrand({tracking_snapshot:{carrier:'Example Carrier',carrier_code:'ABCU'}},names,scacs),{key:null,name:'Example Carrier'});
  assert.deepEqual(carrierBrand({carrier_override:'SCAC:FOOB'},names,scacs),{key:'SCAC:FOOB',name:'FOOB'});
});
