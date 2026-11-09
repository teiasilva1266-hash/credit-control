import test from 'node:test';import assert from 'node:assert/strict';import {moduleUrl} from './load-module.mjs';
const {cascadeDates}=await import(await moduleUrl(new URL('../lib/cascade-dates.ts',import.meta.url)));
const {apply,loanBalance}=await import(await moduleUrl(new URL('../lib/credit.ts',import.meta.url)));
const rows=()=>[1,2,3].map((n)=>({id:'p'+n,number:n,due:`2026-${String(n+9).padStart(2,'0')}-08`,amount:10000,capital:10000,interest:0,paid:0}));
test('October 25 cascades to November 25 and December 25, persists without changing loan amounts',()=>{
 const installments=rows(),dates=cascadeDates(installments,'p1','2026-10-25');assert.deepEqual(Object.values(dates),['2026-10-25','2026-11-25','2026-12-25']);
 const d={clients:[],loans:[{id:'l',status:'Em andamento',principal:30000,installments}],agreements:[],payments:[{id:'historical',loanId:'l',amount:1}],audit:[]},snapshot=structuredClone(d);
 apply(d,{type:'editLoan',loan:{id:'l',dueDates:dates,notes:''}});assert.deepEqual(d.loans[0].installments.map(p=>p.due),Object.values(dates));assert.equal(loanBalance(d.loans[0]),30000);assert.equal(d.loans[0].principal,30000);assert.deepEqual(d.payments,snapshot.payments);
});
test('starts at changed installment, protects paid rows, preserves period and end-of-month anchor',()=>{
 const r=rows();assert.deepEqual(cascadeDates(r,'p2','2026-11-25'),{p2:'2026-11-25',p3:'2026-12-25'});
 r[1].paid=r[1].amount;assert.deepEqual(cascadeDates(r,'p1','2027-01-31'),{p1:'2027-01-31',p3:'2027-03-31'});
 assert.deepEqual(Object.values(cascadeDates(rows(),'p1','2027-01-31')),['2027-01-31','2027-02-28','2027-03-31']);
 assert.deepEqual(Object.values(cascadeDates(rows(),'p1','2028-01-31')),['2028-01-31','2028-02-29','2028-03-31']);
 assert.deepEqual(Object.values(cascadeDates(rows(),'p1','2026-10-25','Semanal')),['2026-10-25','2026-11-01','2026-11-08']);
 assert.throws(()=>cascadeDates(r,'p1','2026-02-30'));
});
test('agreement dates include partial payments but preserve receipts and balance',()=>{
 const r=rows();r[1].paid=1000;const d={clients:[],loans:[],agreements:[{id:'g',status:'Em andamento',principal:30000,installments:r}],payments:[{loanId:'g',installmentId:'p2',amount:1000}],audit:[]};const before=structuredClone(d);
 apply(d,{type:'editAgreement',agreement:{id:'g',dueDates:cascadeDates(r,'p1','2026-10-25')}});
 assert.deepEqual(d.agreements[0].installments.map(p=>p.due),['2026-10-25','2026-11-25','2026-12-25']);assert.equal(loanBalance(d.agreements[0]),29000);assert.deepEqual(d.payments,before.payments);assert.equal(d.agreements[0].installments[1].paid,1000);
});
