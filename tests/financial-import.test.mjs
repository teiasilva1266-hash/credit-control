import test from 'node:test';
import assert from 'node:assert/strict';
import {moduleUrl} from './load-module.mjs';
const {importFinancial,planFinancialImport}=await import(await moduleUrl(new URL('../lib/financial-import.ts',import.meta.url)));
const base=()=>({clients:[{id:'local-client',sourceId:'hercules:client',name:'Nome atualizado',document:'123',notes:'preservar'}],loans:[],agreements:[],payments:[],audit:[]});
const payload=()=>({format:'credit-control-financial-v1',batchId:'test',clients:[{sourceId:'hercules:client',name:'Nome antigo',document:'123'}],loans:[{sourceId:'hercules:loan',clientSourceId:'hercules:client',principal:10000,rate:10,mode:'Só Juros',system:'Simples',period:'Mensal',status:'Renegociado',initial:'2026-01-01',created:'2026-01-01',installments:[{id:'hercules:loan:p:1',number:1,due:'2026-02-01',amount:1000,capital:0,interest:1000,paid:0}]}],agreements:[{sourceId:'hercules:agreement',loanSourceId:'hercules:loan',clientSourceId:'hercules:client',principal:10000,original:11000,rate:0,mode:'Parcelas',system:'Simples',period:'Mensal',status:'Em andamento',initial:'2026-02-01',created:'2026-02-01',installments:[{id:'hercules:agreement:p:1',number:1,due:'2026-02-01',amount:5000,capital:5000,interest:0,paid:5000},{id:'hercules:agreement:p:2',number:2,due:'2026-03-01',amount:5000,capital:5000,interest:0,paid:0}]}],payments:[{sourceId:'hercules:payment',contractSourceId:'hercules:agreement',agreement:true,amount:5000,date:'2026-02-01',type:'Parcela'},{sourceId:'hercules:orphan',contractSourceId:'hercules:missing',unresolvedSourceLoanId:'missing',amount:200,date:'2026-01-01',type:'Juros'}],control:{loans:1,agreements:1,payments:2,paymentsTotal:5200,unlinkedPayments:1,unlinkedAmount:200,agreementBalance:5000,loanBalance:0}});
test('preserves edited clients, counts agreement only once, and never reapplies old payments',()=>{const d=base();importFinancial(d,payload());assert.equal(d.clients.length,1);assert.equal(d.clients[0].name,'Nome atualizado');assert.equal(d.agreements[0].clientId,'local-client');assert.equal(d.agreements[0].installments[1].paid,0);assert.equal(d.payments.length,2);assert.equal(d.payments[1].clientId,'');assert.equal(d.migrations[0].summary.agreementBalance,5000);assert.equal(d.migrations[0].summary.loanBalance,0);const before=structuredClone(d);importFinancial(d,payload());assert.deepEqual(d,before)});
test('rejects mismatched controls before any mutation',()=>{const d=base(),p=payload(),before=structuredClone(d);p.control.paymentsTotal++;assert.throws(()=>importFinancial(d,p),/conferência/);assert.deepEqual(d,before)});
test('does not restore archived clients with debt or merge over existing finance',()=>{const d=base();d.clients[0].deleted=true;assert.throws(()=>planFinancialImport(d,payload()),/arquivado/);const other=base();other.payments.push({id:'manual'});assert.throws(()=>importFinancial(other,payload()),/já possui/)});
test('rejects duplicate payments and inconsistent installments',()=>{let p=payload();p.payments.push(p.payments[0]);assert.throws(()=>planFinancialImport(base(),p),/repetido/);p=payload();p.agreements[0].installments[0].paid=6000;assert.throws(()=>planFinancialImport(base(),p),/Parcela inconsistente/)});

test('keeps Só Juros principal open when legacy import says Quitado but only interest was paid',()=>{
 const d=base(),p=payload();
 p.loans=[{sourceId:'hercules:pretinha',clientSourceId:'hercules:client',principal:100000,rate:30,mode:'Só Juros',system:'Simples',period:'Mensal',status:'Quitado',initial:'2026-05-09',created:'2026-05-09',installments:Array.from({length:6},(_,i)=>({id:'hercules:pretinha:p:'+String(i+1),number:i+1,due:['2026-05-09','2026-06-08','2026-07-08','2026-08-07','2026-09-10','2026-10-10'][i],amount:30000,capital:0,interest:30000,paid:30000}))}];
 p.agreements=[];
 p.payments=Array.from({length:6},(_,i)=>({sourceId:'hercules:pretinha:payment:'+String(i+1),contractSourceId:'hercules:pretinha',amount:30000,date:['2026-05-09','2026-06-08','2026-07-08','2026-08-07','2026-09-10','2026-10-10'][i],type:'Juros'}));
 p.control={loans:1,agreements:0,payments:6,paymentsTotal:180000,unlinkedPayments:0,unlinkedAmount:0,agreementBalance:0,loanBalance:100000};
 const plan=planFinancialImport(d,p);
 assert.equal(plan.added.loans[0].status,'Em andamento');
 assert.equal(plan.summary.loanBalance,100000);
 assert.equal(plan.summary.paymentsTotal,180000);
 const imported=importFinancial(d,p);
 assert.equal(imported.loans[0].status,'Em andamento');
 assert.equal(imported.loans[0].principal,100000);
 assert.equal(imported.payments.length,6);
 assert.equal(imported.migrations[0].summary.loanBalance,100000);
});
test('accepts an explicit capital-settled confirmation for a Só Juros loan',()=>{
 const d=base(),p=payload();
 p.loans=[{sourceId:'hercules:settled-interest-only',clientSourceId:'hercules:client',principal:100000,rate:30,mode:'Só Juros',system:'Simples',period:'Mensal',status:'Quitado',capitalSettled:true,initial:'2026-05-09',created:'2026-05-09',installments:[{id:'hercules:settled-interest-only:p:1',number:1,due:'2026-05-09',amount:30000,capital:0,interest:30000,paid:30000}]}];
 p.agreements=[];p.payments=[];
 p.control={loans:1,agreements:0,payments:0,paymentsTotal:0,unlinkedPayments:0,unlinkedAmount:0,agreementBalance:0,loanBalance:0};
 assert.equal(planFinancialImport(d,p).added.loans[0].status,'Quitado');
 assert.equal(planFinancialImport(d,p).summary.loanBalance,0);
});

test('preserves a Só Juros loan as settled when history contains an explicit full Quitação',()=>{
 const d=base(),p=payload();
 p.loans=[{sourceId:'hercules:paid-interest-only',clientSourceId:'hercules:client',principal:50000,rate:30,mode:'Só Juros',system:'Simples',period:'Mensal',status:'Quitado',initial:'2026-05-06',created:'2026-05-06',installments:[{id:'hercules:paid-interest-only:p:1',number:1,due:'2026-10-27',amount:15000,capital:0,interest:15000,paid:15000}]}];
 p.agreements=[];
 p.payments=[{sourceId:'hercules:paid-interest-only:interest',contractSourceId:'hercules:paid-interest-only',amount:15000,date:'2026-10-28',type:'Juros'},{sourceId:'hercules:paid-interest-only:settlement',contractSourceId:'hercules:paid-interest-only',amount:65000,date:'2026-10-29',type:'Quitação'}];
 p.control={loans:1,agreements:0,payments:2,paymentsTotal:80000,unlinkedPayments:0,unlinkedAmount:0,agreementBalance:0,loanBalance:0};
 const plan=planFinancialImport(d,p);
 assert.equal(plan.added.loans[0].capitalSettled,true);
 assert.equal(plan.added.loans[0].status,'Quitado');
 assert.equal(plan.summary.loanBalance,0);
});
\ntest('rejects an imported interest allocation above the received payment without mutation',()=>{
 const d=base(),p=payload(),before=structuredClone(d);
 p.payments[0].interestAmount=p.payments[0].amount+1;
 assert.throws(()=>planFinancialImport(d,p),/Pagamento inválido/);
 assert.deepEqual(d,before);
});
