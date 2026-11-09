import test from 'node:test';
import assert from 'node:assert/strict';
import {moduleUrl} from './load-module.mjs';
const {dueSummary}=await import(await moduleUrl(new URL('../lib/due-summary.ts',import.meta.url)));
test('due totals separate overdue from today and month end, retaining only unpaid balances',()=>{
 const rows=[
  {due:'2026-09-30',amount:10000,paid:2500},
  {due:'2026-10-12',amount:5000,paid:5000},
  {due:'2026-10-13',amount:20000,paid:1000},
  {due:'2026-10-20',amount:30000,paid:0},
  {due:'2026-10-31',amount:40000,paid:0},
  {due:'2026-11-01',amount:50000,paid:0},
 ];
 const before=JSON.stringify(rows);
 assert.deepEqual(dueSummary(rows,'2026-10-13','2026-10-20'),{overdue:{count:1,amount:7500},month:{count:3,amount:89000},week:{count:2,amount:49000}});
 assert.equal(JSON.stringify(rows),before);
 assert.deepEqual(dueSummary([], '2026-10-13','2026-10-20'),{overdue:{count:0,amount:0},month:{count:0,amount:0},week:{count:0,amount:0}});
});
test('next seven days can cross the year without inflating the current month total',()=>{
 const rows=[{due:'2026-12-31',amount:100,paid:0},{due:'2027-01-01',amount:200,paid:0},{due:'2027-01-07',amount:400,paid:0}];
 assert.deepEqual(dueSummary(rows,'2026-12-31','2027-01-07'),{overdue:{count:0,amount:0},month:{count:1,amount:100},week:{count:3,amount:700}});
});
