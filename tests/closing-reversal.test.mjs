import test from 'node:test';import assert from 'node:assert/strict';import {moduleUrl} from './load-module.mjs';
const {apply,loanBalance}=await import(await moduleUrl(new URL('../lib/credit.ts',import.meta.url)));
const {daySummary}=await import(await moduleUrl(new URL('../lib/day-closing.ts',import.meta.url)));
const {reversalProblem}=await import(await moduleUrl(new URL('../lib/payment-reversal.ts',import.meta.url)));
const {buildReports,emptyReportFilters}=await import(await moduleUrl(new URL('../lib/reports.ts',import.meta.url)));
const {enrichActivity}=await import(await moduleUrl(new URL('../lib/activity.ts',import.meta.url)));
const {paymentReceipt,receiptText}=await import(await moduleUrl(new URL('../lib/receipt.ts',import.meta.url)));
function setup(mode='Parcelas',agreement=false){const l={id:'l',clientId:'c',kind:agreement?'Acordo':'Empréstimo',mode,period:'Mensal',system:'Simples',principal:mode==='Só Juros'?100000:15000,rate:mode==='Só Juros'?15:0,initial:'2026-01-01',created:'2026-01-01',status:'Em andamento',installments:[{id:'p',number:1,due:'2026-01-10',amount:15000,capital:mode==='Só Juros'?0:15000,interest:mode==='Só Juros'?15000:0,paid:0}]};return {clients:[{id:'c',name:'Cliente'}],loans:agreement?[]:[l],agreements:agreement?[l]:[],payments:[],audit:[]};}
const pay=(d,more={})=>apply(d,{type:'payment',loanId:'l',installmentId:'p',amount:15000,lateFee:3000,paymentMethod:'Pix',date:'2026-01-20',token:crypto.randomUUID(),agreement:d.agreements.length>0,...more});
function reverse(d,id=d.payments[0].id){const before=structuredClone(d),a={type:'reversePayment',paymentId:id,confirmation:'ESTORNAR',reason:'Lançamento duplicado'};return enrichActivity(before,apply(d,a),a,'owner');}
test('reversal restores installments, removes fees and receipts from totals, preserves marked receipt and audit',()=>{
 for(const agreement of [false,true]){const d=setup('Parcelas',agreement),before=structuredClone(d),l=(agreement?d.agreements:d.loans)[0];pay(d);const id=d.payments[0].id;assert.equal(loanBalance(l),0);reverse(d);assert.deepEqual(l,before[agreement?'agreements':'loans'][0]);assert.equal(d.payments.length,1);assert.ok(d.payments[0].reversedAt);assert.match(receiptText(paymentReceipt(d,id)),/ESTORNADO/);assert.equal(buildReports(d,emptyReportFilters,'2026-01-20').summary.received,0);assert.equal(daySummary(d,'2026-01-20').total,0);assert.match(d.audit.at(-1).summary,/estornado/);const audit=d.audit.length;reverse(d,id);assert.equal(d.audit.length,audit);}
});
test('interest-only renewal and settlement are reversed without leaving phantom installment or losing capital',()=>{
 for(const settle of [false,true]){const d=setup('Só Juros'),before=structuredClone(d.loans[0]);pay(d,settle?{action:'settle',amount:115000}:{});if(!settle)assert.equal(d.loans[0].installments.length,2);reverse(d);assert.deepEqual(d.loans[0],before);assert.equal(loanBalance(d.loans[0]),115000);}
});
test('latest-first partial reversals retain earlier receipts; changed schedules and renegotiation block mutation',()=>{
 const d=setup();pay(d,{amount:5000});const first=d.payments[0].id;pay(d,{amount:10000});const before=structuredClone(d);assert.throws(()=>reverse(d,first),/recentes/);assert.deepEqual(d,before);reverse(d);assert.equal(d.loans[0].installments[0].paid,5000);reverse(d,first);assert.equal(d.loans[0].installments[0].paid,0);
 for(const edit of [l=>l.installments[0].due='2026-02-01',l=>l.deleted=true,l=>l.status='Renegociado']){const x=setup();pay(x);edit(x.loans[0]);const saved=structuredClone(x);assert.throws(()=>reverse(x));assert.deepEqual(x,saved)}
});
test('old, foreign, and unconfirmed payment reversals do not change data',()=>{
 const d=setup();pay(d);for(const a of [{paymentId:'foreign',confirmation:'ESTORNAR',reason:'Erro'},{paymentId:d.payments[0].id,reason:'Erro'},{paymentId:d.payments[0].id,confirmation:'ESTORNAR',reason:''}]){const before=structuredClone(d);assert.throws(()=>apply(d,{type:'reversePayment',...a}));assert.deepEqual(d,before)}
 delete d.payments[0].undo;assert.match(reversalProblem(d,d.payments[0]),/antigo/);assert.throws(()=>reverse(d));
});
test('day closing counts base plus fees once, identifies method and saves difference without changing finance',()=>{
 const d=setup();pay(d);const before=structuredClone(d),a={type:'closeDay',date:'2026-01-20',counted:{Pix:18000,Dinheiro:0,Outros:0},notes:'Conferido com extrato'};
 enrichActivity(before,apply(d,a),a,'owner');const c=d.dayClosings[0];assert.equal(c.expected,18000);assert.equal(c.base,15000);assert.equal(c.fees,3000);assert.equal(c.methods.Pix,18000);assert.equal(c.difference,0);assert.deepEqual(d.loans,before.loans);assert.deepEqual(d.payments,before.payments);assert.equal(d.audit.at(-1).entity,'Fechamento');
 reverse(d);assert.notEqual(daySummary(d,c.date).fingerprint,c.fingerprint);assert.equal(c.expected,18000);apply(d,{...a,counted:{Pix:1000,Dinheiro:0,Outros:0}});assert.equal(d.dayClosings[0].difference,1000);assert.equal(d.dayClosings.length,2);
});
test('old methods remain unknown, duplicate receipts excluded, invalid closing and methods rejected atomically',()=>{
 const d=setup();pay(d,{paymentMethod:undefined});d.payments.push(structuredClone(d.payments[0]));const s=daySummary(d,'2026-01-20');assert.equal(s.total,18000);assert.equal(s.methods['Não informado'],18000);
 for(const a of [{date:'2026-02-30',counted:{Pix:0,Dinheiro:0,Outros:0}},{date:'2999-01-01',counted:{Pix:0,Dinheiro:0,Outros:0}},{date:'2026-01-20',counted:{Pix:-1,Dinheiro:0,Outros:0}}]){const before=structuredClone(d);assert.throws(()=>apply(d,{type:'closeDay',...a}));assert.deepEqual(d,before)}
 const x=setup(),before=structuredClone(x);assert.throws(()=>pay(x,{paymentMethod:'invalid'}));assert.deepEqual(x,before);
});
test('daily closing UI renders existing saved comparison and staleness',async()=>{
 const {default:Closing}=await import(await moduleUrl(new URL('../app/day-closing.tsx',import.meta.url)));const {createElement}=await import('react');const {renderToStaticMarkup}=await import('react-dom/server');const html=renderToStaticMarkup(createElement(Closing,{data:setup(),busy:false,onSave:async()=>{}}));assert.match(html,/Fechamento do dia/);assert.match(html,/Salvar conferência do dia/);assert.match(html,/Pix/);assert.match(html,/Não informado/);
});
