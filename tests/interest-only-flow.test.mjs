import test from 'node:test';
import assert from 'node:assert/strict';
import {moduleUrl} from './load-module.mjs';
const {apply,loanBalance}=await import(await moduleUrl(new URL('../lib/credit.ts',import.meta.url)));
test('interest-only loan renews after interest payment, preserves capital and closes on total payment without duplicate receipts',()=>{
 const data={clients:[{id:'c',status:'Ativo'}],loans:[],agreements:[],payments:[]};
 apply(data,{type:'loan',loan:{clientId:'c',principal:100000,rate:10,n:1,start:'2025-01-31',period:'Mensal',system:'Simples',mode:'Só Juros'}});
 const l=data.loans[0];assert.equal(l.installments[0].capital,0);assert.equal(l.installments[0].amount,10000);
 const pay={type:'payment',loanId:l.id,installmentId:l.installments[0].id,amount:10000,date:'2025-01-31',token:'interest-1',action:'partial'};
 apply(data,pay);apply(data,pay);
 assert.equal(l.principal,100000);assert.equal(l.status,'Em andamento');assert.equal(l.installments.length,2);assert.equal(l.installments[1].due,'2025-02-28');assert.equal(data.payments.length,1);assert.equal(data.payments[0].type,'Juros');
 const total=loanBalance(l);assert.equal(total,110000);
 const settle={type:'payment',loanId:l.id,installmentId:l.installments[1].id,amount:total,date:'2025-02-28',token:'settlement-1',action:'settle'};
 apply(data,settle);apply(data,settle);
 assert.equal(l.status,'Quitado');assert.equal(loanBalance(l),0);assert.equal(l.installments.length,2);assert.equal(data.payments.length,2);assert.equal(data.payments[0].type,'Quitação');
 assert.equal(l.capitalSettled,true);
 apply(data,{type:'reversePayment',paymentId:data.payments[0].id,confirmation:'ESTORNAR',reason:'Teste de reversão da quitação'});
 assert.equal(l.status,'Em andamento');assert.equal(l.capitalSettled,undefined);assert.equal(loanBalance(l),110000);
});

test('legacy Quitado status cannot close a Só Juros principal without explicit capital settlement',()=>{
 const legacy={id:'legacy',mode:'Só Juros',status:'Quitado',principal:100000,installments:[{amount:10000,paid:10000}]};
 assert.equal(loanBalance(legacy),100000);
 legacy.capitalSettled=true;
 assert.equal(loanBalance(legacy),0);
});
