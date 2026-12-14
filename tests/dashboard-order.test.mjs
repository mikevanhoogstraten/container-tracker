import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {compareDashboardContainers as cmp} from '../src/dashboard-order.js';
const order=(...rows)=>rows.sort(cmp).map(r=>r.container_number);
const row=(container_number,eta,unloading_date)=>({container_number,eta,unloading_date});
test('arrival date always outweighs unloading date',()=>assert.deepEqual(order(row('A','2026-12-20','2026-12-22'),row('B','2026-12-19','2026-12-29')),['B','A']));
test('equal arrival dates put earliest unloading first and missing unloading last',()=>assert.deepEqual(order(row('A','2026-12-20',null),row('B','2026-12-20','2026-12-22'),row('C','2026-12-20','2026-12-21')),['C','B','A']));
test('a blank ETA is not a shared arrival date; blank ETA goes below known ETA',()=>assert.deepEqual(order(row('A',null,'2026-12-30'),row('B','','2026-12-16'),row('C','2026-12-20',null)),['C','A','B']));
test('equal or missing unloading dates retain a deterministic container-number order',()=>assert.deepEqual(order(row('Z','2026-12-20','2026-12-22'),row('B','2026-12-20','2026-12-22'),row('A','2026-12-20',null)),['B','Z','A']));
