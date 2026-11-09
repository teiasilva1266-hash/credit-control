import test from 'node:test';
import assert from 'node:assert/strict';
import {moduleUrl} from './load-module.mjs';
const {revenueProjection}=await import(await moduleUrl(new URL('../lib/revenue-projection.ts',import.meta.url)));
const loan=(extra={})=>({id:'l',clientId:'c',principal:100000,rate:10,period:'Mensal',mode:'Só Juros',status:'Em andamento',installments:[{number:1,due:'2026-10-20',amount:10000,interest:10000,paid:0}],...extra});
test('interest-only continues beyond the stored installment without changing the contract',()=>{
 const loans=[loan()];const before=JSON.stringify(loans);const f=revenueProjection(loans,[],'2026-10-13');
 assert.equal(f.months.length,12);assert.ok(f.months.every(m=>m.loans===10000));assert.equal(f.total,120000);assert.equal(f.estimated,110000);assert.equal(JSON.stringify(loans),before);
});
test('actual receipts reduce current forecast; agreements stop at their last installment',()=>{
 const l=loan({installments:[{number:1,due:'2026-10-20',amount:10000,interest:10000,paid:4000}]});
 const g={id:'g',clientId:'c',status:'Em andamento',mode:'Parcelas',installments:[{number:1,due:'2026-10-18',amount:26000,paid:6000},{number:2,due:'2026-11-18',amount:26000,paid:0}]};
 const f=revenueProjection([l],[g],'2026-10-13');assert.equal(f.months[0].total,26000);assert.equal(f.months[1].total,36000);assert.equal(f.months[2].agreements,0);
});
test('overdue is separate; closed, renegotiated and archived contracts are excluded',()=>{
 const old=loan({installments:[{number:1,due:'2026-09-20',amount:10000,interest:10000,paid:2000}]});
 const f=revenueProjection([old,loan({status:'Quitado'}),loan({status:'Renegociado'}),loan({deleted:true})],[],'2026-10-13');
 assert.equal(f.overdue.total,8000);assert.equal(f.months[0].total,10000);assert.equal(f.total,120000);
});
test('existing future installments are not projected twice and paid installments stay excluded',()=>{
 const f=revenueProjection([loan({installments:[{number:1,due:'2026-10-20',amount:10000,interest:10000,paid:10000},{number:2,due:'2026-11-20',amount:10000,interest:10000,paid:0}]})],[],'2026-10-13');
 assert.equal(f.months[0].total,0);assert.equal(f.months[1].total,10000);assert.equal(f.months[1].estimated,0);assert.equal(f.months[2].estimated,10000);
});
test('fixed loans project only their remaining interest, never principal or a renewal',()=>{
 const f=revenueProjection([loan({mode:'Parcelas',installments:[{number:1,due:'2026-10-20',amount:30000,interest:10000,capital:20000,paid:12000}]})],[],'2026-10-13');assert.equal(f.total,0);
});
test('month end and year rollover follow the payment renewal calendar',()=>{
 const f=revenueProjection([loan({installments:[{number:1,due:'2026-12-31',amount:10000,interest:10000,paid:0}]})],[],'2026-12-01',4);
 assert.deepEqual(f.months.map(m=>m.entries[0].due),['2026-12-31','2027-01-31','2027-02-28','2027-03-28']);
});
