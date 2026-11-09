import test from 'node:test';import assert from 'node:assert/strict';import {moduleUrl} from './load-module.mjs';
const {apply,loanBalance}=await import(await moduleUrl(new URL('../lib/credit.ts',import.meta.url)));
const {enrichActivity}=await import(await moduleUrl(new URL('../lib/activity.ts',import.meta.url)));
const {receivedInterest}=await import(await moduleUrl(new URL('../lib/received-interest.ts',import.meta.url)));
const {buildReports,emptyReportFilters}=await import(await moduleUrl(new URL('../lib/reports.ts',import.meta.url)));
const {paymentReceipt,receiptText}=await import(await moduleUrl(new URL('../lib/receipt.ts',import.meta.url)));
function setup(agreement=false){const l={id:'l',clientId:'c',principal:15000,rate:0,mode:'Parcelas',period:'Mensal',system:'Simples',status:'Em andamento',initial:'2026-01-01',created:'2026-01-01',kind:agreement?'Acordo':'Empréstimo',installments:[{id:'p',number:1,due:'2026-01-10',amount:15000,capital:15000,interest:0,paid:0}]};return {clients:[{id:'c',name:'Cliente'}],loans:agreement?[]:[l],agreements:agreement?[l]:[],payments:[],audit:[]};}
const action=(extra={})=>({type:'payment',loanId:'l',installmentId:'p',amount:15000,lateFee:30000,date:'2026-01-20',token:'t',...extra});
test('150 parcel + 300 late fee = 450 received once, no extra capital or balance reduction',()=>{
 for(const agreement of [false,true]){const d=setup(agreement),before=structuredClone(d),a=action({agreement});enrichActivity(before,apply(d,a),a,'owner');const l=(agreement?d.agreements:d.loans)[0],p=d.payments[0];
 assert.equal(p.amount,45000);assert.equal(p.baseAmount,15000);assert.equal(p.lateFee,30000);assert.equal(l.principal,15000);assert.equal(l.installments[0].paid,15000);assert.equal(loanBalance(l),0);assert.equal(receivedInterest(d.payments,d.loans,d.agreements),agreement?15000:0);
 const report=buildReports(d,{...emptyReportFilters},'2026-01-20');assert.equal(report.summary.received,45000);assert.equal(report.summary.lateFees,30000);assert.equal(report.summary.capital,0);assert.equal(report.monthly[0].lateFees,30000);assert.equal(report.payments[0].baseAmount,15000);
 const receipt=paymentReceipt(d,p.id);assert.equal(receipt.lateFee,30000);assert.match(receiptText(receipt),/Acréscimo por atraso/);assert.ok(d.audit[0].changes.some(c=>c.field==='Acréscimo por atraso'));
 apply(d,a);assert.equal(d.payments.length,1);assert.equal(d.audit.length,1);
 }
});
test('partial payment plus fee leaves correct principal and outstanding forecast; legacy fields unchanged',()=>{
 const d=setup();apply(d,action({amount:5000,lateFee:10000}));assert.equal(loanBalance(d.loans[0]),10000);const r=buildReports(d,{...emptyReportFilters},'2026-01-20');assert.equal(r.summary.capital,10000);assert.equal(r.summary.received,15000);assert.equal(r.summary.lateFees,10000);
 apply(d,action({amount:10000,lateFee:0,token:'second'}));assert.equal(d.payments[0].amount,10000);assert.equal(d.payments[0].lateFee,undefined);assert.equal(d.payments[0].baseAmount,undefined);assert.equal(loanBalance(d.loans[0]),0);
});
test('interest-only installment and full settlement keep interest separate from fee',()=>{
 for(const settle of [false,true]){const d=setup(),l=d.loans[0];l.principal=100000;l.rate=15;l.mode='Só Juros';l.installments[0].capital=0;l.installments[0].interest=15000;
 apply(d,action({action:settle?'settle':'partial',amount:settle?115000:15000}));assert.equal(receivedInterest(d.payments,d.loans,d.agreements),15000);assert.equal(d.payments[0].amount,settle?145000:45000);assert.equal(l.principal,100000);
 const r=buildReports(d,{...emptyReportFilters},'2026-01-20');assert.equal(r.summary.lateFees,30000);assert.equal(r.monthly[0].settlements,settle?115000:0);assert.equal(r.summary.capital,settle?0:100000);
 }
});
test('invalid fees and overpayments reject atomically',()=>{
 for(const bad of [-1,1.2,'300',NaN,Infinity,1e11]){const d=setup(),before=structuredClone(d);assert.throws(()=>apply(d,action({lateFee:bad})));assert.deepEqual(d,before)}
 const d=setup(),before=structuredClone(d);assert.throws(()=>apply(d,action({amount:45000,lateFee:0})));assert.deepEqual(d,before);
});
test('payment form shows two amounts and total, keeping fee zero unless entered',async()=>{
 const {default:Form}=await import(await moduleUrl(new URL('../app/payment-fields.tsx',import.meta.url)));const {createElement}=await import('react');const {renderToStaticMarkup}=await import('react-dom/server');const d=setup(),l=d.loans[0];const html=renderToStaticMarkup(createElement(Form,{loan:l,installment:l.installments[0],settle:false,clientName:'Cliente'}));
 assert.match(html,/name="lateFee"/);assert.match(html,/Total recebido/);assert.match(html,/value="0.00"/);assert.match(html,/Usar valor calculado/);
});
