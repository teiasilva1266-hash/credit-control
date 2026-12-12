import test from 'node:test';
import assert from 'node:assert/strict';
import {moduleUrl} from './load-module.mjs';
const {forecastRanges,nextDueRows}=await import(await moduleUrl(new URL('../lib/dashboard-summary.ts',import.meta.url)));
test('forecast joins equal consecutive months across years, retaining the monthly amount',()=>{
 const rows=['2026-11','2026-12','2027-01','2027-02','2027-03','2027-04','2027-05','2027-06','2027-07'].map(month=>({month,loans:0,agreements:26000,total:26000}));
 const result=forecastRanges(rows);assert.equal(result.length,1);assert.equal(result[0].month,'2026-11');assert.equal(result[0].end,'2027-07');assert.equal(result[0].total,26000);assert.equal(result[0].count,9);
 assert.equal(forecastRanges([rows[0],rows[2]]).length,2);assert.equal(forecastRanges([rows[0],{...rows[1],total:30000,loans:4000}]).length,2);
});
test('all unpaid installments are displayed, ordered by due date and without mutating source rows',()=>{
 const l={id:'a',installments:[{due:'2027-07-08'},{due:'2026-11-08'},{due:'2026-12-08'}]},b={id:'b',mode:'Só Juros',installments:[{due:'2026-10-09'}]};
 const rows=[{id:'2',l,due:'2026-12-08',number:2,amount:100,paid:0},{id:'1',l,due:'2026-11-08',number:1,amount:100,paid:0},{id:'3',l:b,due:'2026-10-09',number:1,amount:100,paid:0},{id:'4',l,due:'2026-09-08',number:0,amount:100,paid:100}];
 const snapshot=JSON.stringify(rows),result=nextDueRows(rows);
 assert.deepEqual(result.map(r=>r.id),['3','1','2']);
 assert.equal(result[1].finalDue,'2027-07-08');
 assert.equal(result[0].finalDue,'');
 assert.equal(JSON.stringify(rows),snapshot);
});
