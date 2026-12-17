import test from 'node:test';
import assert from 'node:assert/strict';
import {moduleUrl} from './load-module.mjs';

const {loanBalance}=await import(await moduleUrl(new URL('../lib/credit.ts',import.meta.url)));

test('loan quitado always leaves Capital em risco, including Só Juros',()=>{
 const loan={status:'Quitado',mode:'Só Juros',principal:1396000,capitalSettled:false,installments:[{amount:30000,paid:30000}]};
 assert.equal(loanBalance(loan),0);
});

test('loan em andamento in Só Juros keeps principal and unpaid interest in risk',()=>{
 const loan={status:'Em andamento',mode:'Só Juros',principal:100000,installments:[{amount:30000,paid:10000}]};
 assert.equal(loanBalance(loan),120000);
});

test('renegotiated original loan stays out of risk',()=>{
 const loan={status:'Renegociado',mode:'Só Juros',principal:100000,installments:[{amount:30000,paid:0}]};
 assert.equal(loanBalance(loan),0);
});

test('quitado installment loan stays out of risk',()=>{
 const loan={status:'Quitado',mode:'Parcelas',principal:100000,installments:[{amount:30000,capital:25000,interest:5000,paid:30000}]};
 assert.equal(loanBalance(loan),0);
});
