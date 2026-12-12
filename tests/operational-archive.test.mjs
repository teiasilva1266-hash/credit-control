import test from 'node:test';
import assert from 'node:assert/strict';
import {moduleUrl} from './load-module.mjs';

const {apply,loanBalance}=await import(await moduleUrl(new URL('../lib/credit.ts',import.meta.url)));

function setup(){
 const data={clients:[{id:'c',name:'Cliente',status:'Ativo'}],loans:[],agreements:[],payments:[],audit:[]};
 apply(data,{type:'loan',loan:{clientId:'c',principal:100000,rate:10,n:3,start:'2026-01-10',period:'Mensal'}});
 return data;
}

test('archives a client with open debt without deleting contracts or payment history',()=>{
 const data=setup(),loan=data.loans[0];
 apply(data,{type:'payment',loanId:loan.id,installmentId:loan.installments[0].id,amount:1000,date:'2026-01-10',token:'client-archive-payment'});
 const before={loans:structuredClone(data.loans),payments:structuredClone(data.payments)};
 apply(data,{type:'archive',entity:'client',id:'c'});
 assert.equal(data.clients[0].deleted,true);
 assert.deepEqual(data.loans,before.loans);
 assert.deepEqual(data.payments,before.payments);
 assert.ok(loanBalance(data.loans[0])>0);
});

test('archives an agreement with receipts without deleting the agreement or its payments',()=>{
 const data=setup(),loan=data.loans[0];
 apply(data,{type:'agreement',loanId:loan.id,amount:120000,n:4,start:'2026-02-10'});
 const agreement=data.agreements[0],previousStatus=loan.previousStatus;
 apply(data,{type:'payment',agreement:true,loanId:agreement.id,installmentId:agreement.installments[0].id,amount:1000,date:'2026-02-10',token:'agreement-archive-payment'});
 const payment=structuredClone(data.payments[0]);
 apply(data,{type:'archive',entity:'agreement',id:agreement.id});
 assert.equal(agreement.deleted,true);
 assert.deepEqual(data.payments[0],payment);
 assert.equal(loan.status,previousStatus);
 assert.equal(data.agreements.length,1);
});
