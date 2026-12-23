import test from 'node:test';
import assert from 'node:assert/strict';
import {maritimeMonth,latestMaritime,maritimeOrigins} from '../src/maritimefare-prices.js';
const rows=[{origin:'CNNGB',week_start:'2026-12-21',containers:{'20GP':{typical:3090},'40HQ':{typical:4818}}},{origin:'CNNGB',week_start:'2026-12-28',containers:{'20GP':{typical:3110}}},{origin:'CNSHA',week_start:'2026-12-28',containers:{'20GP':{typical:2500}}}];
test('route-specific monthly aggregation and missing sizes',()=>{assert.equal(maritimeMonth(rows,'CNNGB','2026-12','20GP').price,3100);assert.equal(maritimeMonth(rows,'CNSHA','2026-12','20GP').price,2500);assert.equal(maritimeMonth(rows,'CNNGB','2026-12','40HQ').price,4818);assert.equal(maritimeMonth(rows,'CNNGB','2027-01','20GP'),null);assert.equal(latestMaritime(rows,'CNNGB').week_start,'2026-12-28')});

test('four supported ports remain separate',()=>{assert.equal(maritimeOrigins.Tianjin,'CNTJN');assert.equal(maritimeOrigins.Xiamen,'CNXMN');assert.notEqual(maritimeOrigins.Tianjin,maritimeOrigins.Xiamen);assert.equal(maritimeMonth(rows,'CNTJN','2026-12','20GP'),null)})
