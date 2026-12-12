import test from 'node:test';
import assert from 'node:assert/strict';
import {moduleUrl} from './load-module.mjs';
const {reconciliationCsv}=await import(await moduleUrl(new URL('../lib/reconciliation.ts',import.meta.url)));
test('CSV export includes statuses and neutralizes spreadsheet formulas',()=>{
 const csv=reconciliationCsv({issues:[{status:'incerto',category:'Histórico',count:1,description:'=HYPERLINK("x")'}],overdue:[{clientId:'c',contractId:'l',due:'2026-01-01',amount:1200,agreement:false}]},[{id:'c',name:'@Nome'}]);
 assert.ok(csv.startsWith('\uFEFF"Status";'));
 assert.ok(csv.includes(`'=HYPERLINK(""x"")`));
 assert.ok(csv.includes("'@Nome"));
 assert.ok(csv.includes('12,00'));
});
