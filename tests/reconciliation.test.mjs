import test from 'node:test';
import assert from 'node:assert/strict';
import {moduleUrl} from './load-module.mjs';
const {reconcilePortfolio}=await import(await moduleUrl(new URL('../lib/reconciliation.ts',import.meta.url)));
test('audit distinguishes confirmed integrity errors from uncertain historical unlinked payments',()=>{
 const data={clients:[{id:'c'}],loans:[{id:'l',clientId:'c',installments:[{amount:1000,paid:100,due:'2026-01-01'}]}],agreements:[],payments:[{id:'p',token:'t',loanId:'l',amount:100,date:'2026-01-02'},{id:'p',token:'t',loanId:null,amount:50,date:'2026-01-03'}]};
 const r=reconcilePortfolio(data,'2026-02-01');
 assert.ok(r.issues.some(x=>x.category==='Pagamentos duplicados'&&x.status==='confirmado'));
 assert.ok(r.issues.some(x=>x.category==='Histórico sem vínculo'&&x.status==='incerto'));
 assert.equal(r.overdue.length,1);assert.equal(r.overdue[0].amount,900);
 assert.equal(data.payments.length,2);
});
test('audit does not flag healthy data or mutate source records',()=>{
 const data={clients:[{id:'c'}],loans:[{id:'l',clientId:'c',installments:[{amount:1000,paid:1000,due:'2026-01-01'}]}],agreements:[],payments:[{id:'p',token:'t',loanId:'l',amount:100,date:'2026-01-02'}]};
 const before=JSON.stringify(data),r=reconcilePortfolio(data,'2026-02-01');
 assert.deepEqual(r.issues,[]);assert.equal(r.overdue.length,0);assert.equal(JSON.stringify(data),before);
});

test('audit detects duplicate contract and installment identifiers',()=>{
 const data={clients:[{id:'c'}],loans:[{id:'same',clientId:'c',installments:[{id:'part',amount:100,paid:0,due:'2026-01-01'}]}],agreements:[{id:'same',clientId:'c',installments:[{id:'part',amount:100,paid:0,due:'2026-01-01'}]}],payments:[]};
 const r=reconcilePortfolio(data,'2026-02-01');
 assert.ok(r.issues.some(x=>x.category==='Contratos duplicados'));
 assert.ok(r.issues.some(x=>x.category==='Parcelas duplicadas'));
});

test('audit detects invalid due dates, mismatched receipt ownership and invalid capital without mutating data',()=>{
 const data={clients:[{id:'c'},{id:'other'}],loans:[{id:'l',clientId:'c',principal:-10,installments:[{id:'i',amount:100,paid:0,due:'data-invalida'}]}],agreements:[],payments:[{id:'p',loanId:'l',clientId:'other',amount:50,date:'2026-01-02'}]};
 const before=JSON.stringify(data),r=reconcilePortfolio(data,'2026-02-01');
 assert.ok(r.issues.some(x=>x.category==='Vencimento inválido'&&x.status==='confirmado'));
 assert.ok(r.issues.some(x=>x.category==='Vínculo de recebimento'&&x.status==='confirmado'));
 assert.ok(r.issues.some(x=>x.category==='Capital inconsistente'&&x.status==='confirmado'));
 assert.equal(JSON.stringify(data),before);
});
