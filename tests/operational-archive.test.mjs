import test from 'node:test';
import assert from 'node:assert/strict';
import {moduleUrl} from './load-module.mjs';

const {apply,loanBalance}=await import(await moduleUrl(new URL('../lib/credit.ts',import.meta.url)));

function setup(){
 const data={clients:[{id:'c',name:'Cliente',status:'Ativo'}],loans:[],agreements:[],payments:[],audit:[]};
 apply(data,{type:'loan',loan:{clientId:'c',principal:100000,rate:10,n:3,start:'2026-01-10',period:'Mensal'}});
 return data;
}

test('does not archive a client with open debt; recovery archive is the reversible alternative',()=>{
 const data=setup(),loan=data.loans[0],before=structuredClone(data);
 assert.throws(()=>apply(data,{type:'archive',entity:'client',id:'c'}),/dívidas em aberto/);
 assert.deepEqual(data,before);
 apply(data,{type:'archiveRecoveryClient',clientId:'c',confirmation:'ARQUIVAR',reason:'Teste'});
 assert.equal(data.clients[0].status,'Bloqueado');
 assert.ok(data.clients[0].recoveryArchivedAt);
 assert.equal(data.loans[0].id,loan.id);
 assert.ok(loanBalance(data.loans[0])>0);
});

test('does not archive an agreement with receipts; its payment-to-contract link remains available',()=>{
 const data=setup(),loan=data.loans[0];
 apply(data,{type:'agreement',loanId:loan.id,amount:120000,n:4,start:'2026-02-10'});
 const agreement=data.agreements[0];
 apply(data,{type:'payment',agreement:true,loanId:agreement.id,installmentId:agreement.installments[0].id,amount:1000,date:'2026-02-10',token:'agreement-archive-payment'});
 const before=structuredClone(data);
 assert.throws(()=>apply(data,{type:'archive',entity:'agreement',id:agreement.id}),/Acordo com pagamentos/);
 assert.deepEqual(data,before);
});
