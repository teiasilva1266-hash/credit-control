import test from 'node:test';
import assert from 'node:assert/strict';
import {moduleUrl} from './load-module.mjs';
const {dailyReceipts}=await import(await moduleUrl(new URL('../lib/daily-receipts.ts',import.meta.url)));
test('daily receipts combine same-day payments using receipt date and exclude deleted/other months',()=>{
 const payments=[{date:'2026-10-08',amount:26000,due:'2026-11-08'},{date:'2026-10-08',amount:4000},{date:'2026-10-09',amount:1000},{date:'2026-11-08',amount:5000},{date:'2026-10-08',amount:9000,deleted:true}];
 const d=dailyReceipts(payments,'2026-10');assert.equal(d.length,31);assert.equal(d[7].total,30000);assert.equal(d[7].count,2);assert.equal(d[0].total,0);assert.equal(d.reduce((n,v)=>n+v.total,0),31000);
});
test('calendar has correct days for February and leap years',()=>{assert.equal(dailyReceipts([],'2026-02').length,28);assert.equal(dailyReceipts([],'2028-02').length,29)});
