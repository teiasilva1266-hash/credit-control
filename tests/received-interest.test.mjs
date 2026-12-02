import test from 'node:test';
import assert from 'node:assert/strict';
import {moduleUrl} from './load-module.mjs';
const {apply, loanBalance}=await import(await moduleUrl(new URL('../lib/credit.ts',import.meta.url)));
const {creditForecast}=await import(await moduleUrl(new URL('../lib/forecast.ts',import.meta.url)));
const {receivedInterest}=await import(await moduleUrl(new URL('../lib/received-interest.ts',import.meta.url)));

function fixture() {
  const data = {clients:[{id:'client',status:'Ativo'}],loans:[],agreements:[],payments:[]};
  apply(data,{type:'loan',loan:{clientId:'client',principal:200000,rate:10,n:10,start:'2025-01-10',period:'Mensal'}});
  apply(data,{type:'agreement',loanId:data.loans[0].id,amount:260000,n:10,start:'2025-01-10'});
  return data;
}
function pay(data, amount, date, token, options = {}) {
  const agreement = options.agreement ?? true;
  const loan = (agreement ? data.agreements : data.loans)[0];
  apply(data,{type:'payment',agreement,loanId:loan.id,installmentId:loan.installments.find(p=>p.amount>p.paid)?.id,amount,date,token,...options});
}
const interest = (data, month='Todos') => receivedInterest(data.payments,data.loans,data.agreements,month);

test('R$260 received in a different month counts once; existing forecast and capital stay intact',()=>{
  const data=fixture();
  assert.equal(creditForecast(data.loans,data.agreements).total,26000);
  assert.equal(interest(data),0);
  pay(data,26000,'2025-02-15','first');
  assert.equal(interest(data,'2025-01'),0);
  assert.equal(interest(data,'2025-02'),26000);
  assert.equal(loanBalance(data.agreements[0]),234000);
  assert.equal(creditForecast(data.loans,data.agreements).total,26000);
  const snapshot=JSON.stringify(data);
  assert.equal(interest(data),26000);
  assert.equal(JSON.stringify(data),snapshot);
  pay(data,26000,'2025-02-15','first');
  assert.equal(data.payments.length,1);
  assert.equal(interest(data),26000);
});

test('partial agreement payments belong to each receipt month, including final settlement',()=>{
  const data=fixture();
  pay(data,10000,'2025-02-15','partial1');
  pay(data,16000,'2025-03-15','partial2');
  pay(data,234000,'2025-04-15','settle',{action:'settle'});
  assert.equal(interest(data,'2025-02'),10000);
  assert.equal(interest(data,'2025-03'),16000);
  assert.equal(interest(data,'2025-04'),234000);
  assert.equal(interest(data),260000);
  assert.equal(loanBalance(data.agreements[0]),0);
  assert.equal(creditForecast(data.loans,data.agreements).total,0);
});

test('ordinary loan payments count only the forecast interest, never capital twice',()=>{
  const data={clients:[{id:'client',status:'Ativo'}],loans:[],agreements:[],payments:[]};
  apply(data,{type:'loan',loan:{clientId:'client',principal:100000,rate:10,n:2,start:'2025-01-10',period:'Mensal'}});
  pay(data,4000,'2025-01-10','loan1',{agreement:false});
  pay(data,56000,'2025-02-10','loan2',{agreement:false});
  assert.equal(interest(data,'2025-01'),4000);
  assert.equal(interest(data,'2025-02'),6000);
  pay(data,60000,'2025-03-10','loan3',{agreement:false,action:'settle'});
  assert.equal(interest(data),20000);
  assert.equal(interest(data,'2025-03'),10000);
});

test('interest-only receipts and settlement preserve principal exclusion',()=>{
  const data={clients:[{id:'client',status:'Ativo'}],loans:[],agreements:[],payments:[]};
  apply(data,{type:'loan',loan:{clientId:'client',principal:100000,rate:10,n:1,start:'2025-01-10',period:'Mensal',mode:'Só Juros'}});
  pay(data,10000,'2025-01-10','interest1',{agreement:false});
  pay(data,110000,'2025-02-10','interest2',{agreement:false,action:'settle'});
  assert.equal(interest(data,'2025-01'),10000);
  assert.equal(interest(data,'2025-02'),10000);
  assert.equal(interest(data),20000);
});

test('uses explicit reconciled interest amount for imported installment payments',()=>{
  const payments=[{id:'imported-payment',loanId:'legacy-loan',type:'Parcela',amount:56000,interestAmount:6000,date:'2025-02-10',touched:[]}];
  assert.equal(receivedInterest(payments,[],[],'2025-02'),6000);
  assert.equal(receivedInterest([{...payments[0],interestAmount:90000}],[],[]),56000);
});

test('all clients and agreements, historical records, deleted payments and duplicate IDs/tokens',()=>{
  const first=fixture(),second=fixture();
  second.clients[0].id='another-client';
  second.agreements[0].clientId='another-client';
  pay(first,26000,'2025-02-10','a');
  pay(second,26000,'2025-02-11','b');
  const p=first.payments[0];
  const payments=[...first.payments,...second.payments,{...p},{...p,id:'duplicate-token'},{...p,id:'deleted',token:'deleted',deleted:true}];
  first.agreements[0].deleted=true;
  assert.equal(receivedInterest(payments,[...first.loans,...second.loans],[...first.agreements,...second.agreements],'2025-02'),52000);
  assert.equal(p.type,'Parcela');
});
