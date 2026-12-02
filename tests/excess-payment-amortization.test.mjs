import test from 'node:test';
import assert from 'node:assert/strict';
import {moduleUrl} from './load-module.mjs';
const {apply,loanBalance}=await import(await moduleUrl(new URL('../lib/credit.ts',import.meta.url)));
const {receivedInterest}=await import(await moduleUrl(new URL('../lib/received-interest.ts',import.meta.url)));
const {reversePayment}=await import(await moduleUrl(new URL('../lib/payment-reversal.ts',import.meta.url)));
const {paymentReceipt,receiptText}=await import(await moduleUrl(new URL('../lib/receipt.ts',import.meta.url)));

function loanFixture(mode='Parcelas'){
 const data={clients:[{id:'c',status:'Ativo'}],loans:[],agreements:[],payments:[],audit:[]};
 apply(data,{type:'loan',loan:{clientId:'c',principal:100000,rate:10,n:mode==='Só Juros'?1:3,start:'2026-01-10',period:'Mensal',system:'Simples',mode}});
 return data;
}
function payment(data,l,amount,token,extra={}) {
 const p=l.installments[0];
 apply(data,{type:'payment',loanId:l.id,installmentId:p.id,amount,date:'2026-01-10',token,...extra});
}

test('overpayment settles selected installment first and amortizes future principal and interest',()=>{
 const data=loanFixture(),l=data.loans[0],first=l.installments[0],oldFutureCapital=l.installments.slice(1).reduce((s,p)=>s+p.capital,0),oldFutureInterest=l.installments.slice(1).reduce((s,p)=>s+p.interest,0);
 const extra=5000;
 payment(data,l,first.amount+extra,'extra-1');
 assert.equal(first.paid,first.amount);
 assert.equal(l.installments.slice(1).reduce((s,p)=>s+p.capital,0),oldFutureCapital-extra);
 assert.ok(l.installments.slice(1).reduce((s,p)=>s+p.interest,0)<oldFutureInterest);
 assert.equal(data.payments[0].amount,first.amount+extra);
 assert.equal(data.payments[0].interestAmount,first.interest);
 assert.equal(data.payments[0].principalAmortized,extra);
 const receipt=paymentReceipt(data,data.payments[0].id);
 assert.equal(receipt.principalAmortized,extra);
 assert.match(receiptText(receipt),/Amortização extra de capital/);
 assert.equal(receivedInterest(data.payments,data.loans,data.agreements),first.interest);
 assert.equal(loanBalance(l),l.installments.slice(1).reduce((s,p)=>s+p.amount-p.paid,0));
});

test('agreement overpayment reduces future agreement installments and excludes excess from interest received',()=>{
 const data=loanFixture(),original=data.loans[0];
 apply(data,{type:'agreement',loanId:original.id,amount:30000,n:3,start:'2026-01-10'});
 const agreement=data.agreements[0],first=agreement.installments[0];
 payment(data,agreement,first.amount+5000,'agreement-extra',{agreement:true});
 assert.equal(first.paid,first.amount);
 assert.equal(agreement.installments.slice(1).reduce((s,p)=>s+p.amount,0),15000);
 assert.equal(receivedInterest(data.payments,data.loans,data.agreements),first.amount);
 assert.equal(loanBalance(agreement),15000);
});

test('interest-only overpayment reduces capital and recalculates next interest, without counting capital as interest',()=>{
 const data=loanFixture('Só Juros'),l=data.loans[0],first=l.installments[0];
 payment(data,l,first.amount+5000,'interest-extra');
 assert.equal(first.paid,first.amount);
 assert.equal(l.principal,95000);
 assert.equal(l.installments.length,2);
 assert.equal(l.installments[1].interest,9500);
 assert.equal(receivedInterest(data.payments,data.loans,data.agreements),first.amount);
 assert.equal(loanBalance(l),104500);
});

test('rejects excess beyond future capital without changing any data',()=>{
 const data=loanFixture(),l=data.loans[0],first=l.installments[0];
 const futureCapital=l.installments.slice(1).reduce((s,p)=>s+p.capital,0),before=structuredClone(data);
 assert.throws(()=>payment(data,l,first.amount+futureCapital+1,'too-much'));
 assert.deepEqual(data,before);
});

test('rejects amortization when a future installment already has a payment, preserving history',()=>{
 const data=loanFixture(),l=data.loans[0];
 l.installments[1].paid=100;
 const before=structuredClone(data);
 assert.throws(()=>payment(data,l,l.installments[0].amount+1000,'future-paid'));
 assert.deepEqual(data,before);
});

test('reversing an excess payment restores every future installment and capital balance',()=>{
 const data=loanFixture(),l=data.loans[0],before=structuredClone(l),first=l.installments[0];
 payment(data,l,first.amount+5000,'undo-extra');
 const recorded=data.payments[0];
 assert.notDeepEqual(l.installments,before.installments);
 assert.equal(reversePayment(data,{paymentId:recorded.id,confirmation:'ESTORNAR',reason:'Teste de reversão do excedente'}),true);
 assert.deepEqual(l.installments,before.installments);
 assert.equal(l.status,before.status);
 assert.equal(data.payments[0].deleted,true);
});
