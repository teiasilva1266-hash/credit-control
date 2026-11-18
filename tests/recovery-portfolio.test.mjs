import test from 'node:test';
import assert from 'node:assert/strict';
import {moduleUrl} from './load-module.mjs';

const {apply,loanBalance}=await import(await moduleUrl(new URL('../lib/credit.ts',import.meta.url)));
const {operationalPortfolio,recoveryContracts,isRecoveryClient}=await import(await moduleUrl(new URL('../lib/recovery-portfolio.ts',import.meta.url)));

function fixture(){
 const data={clients:[{id:'active',name:'Ativo',status:'Ativo'},{id:'late',name:'Em recuperação',status:'Ativo'}],loans:[],agreements:[],payments:[],audit:[]};
 apply(data,{type:'loan',loan:{clientId:'late',principal:100000,rate:10,n:2,start:'2025-01-10',period:'Mensal'}});
 apply(data,{type:'loan',loan:{clientId:'active',principal:50000,rate:5,n:2,start:'2025-01-10',period:'Mensal'}});
 const loan=data.loans.find(x=>x.clientId==='late');
 apply(data,{type:'agreement',loanId:loan.id,amount:120000,n:4,start:'2025-02-10'});
 return data;
}

test('archive requires explicit confirmation and preserves all contracts and payment history',()=>{
 const data=fixture(),before=JSON.stringify({loans:data.loans,agreements:data.agreements,payments:data.payments});
 assert.throws(()=>apply(data,{type:'archiveRecoveryClient',clientId:'late',confirmation:'SIM'}));
 assert.equal(JSON.stringify({loans:data.loans,agreements:data.agreements,payments:data.payments}),before);
 apply(data,{type:'archiveRecoveryClient',clientId:'late',confirmation:'ARQUIVAR',reason:'Atrasos'});
 const client=data.clients.find(c=>c.id==='late');
 assert.ok(client.recoveryArchivedAt);
 assert.equal(client.status,'Bloqueado');
 assert.equal(client.recoveryReason,'Atrasos');
 assert.equal(data.loans.length,2);
 assert.equal(data.agreements.length,1);
 assert.equal(data.audit.filter(x=>x.type==='archiveRecoveryClient').length,1);
 apply(data,{type:'archiveRecoveryClient',clientId:'late',confirmation:'ARQUIVAR'});
 assert.equal(data.audit.filter(x=>x.type==='archiveRecoveryClient').length,1);
});

test('archived client contracts disappear only from operational portfolio and remain available for recovery',()=>{
 const data=fixture();
 apply(data,{type:'archiveRecoveryClient',clientId:'late',confirmation:'ARQUIVAR'});
 const view=operationalPortfolio(data);
 assert.equal(view.loans.length,1);
 assert.equal(view.loans[0].clientId,'active');
 assert.equal(view.agreements.length,0);
 assert.equal(data.loans.length,2);
 assert.equal(data.agreements.length,1);
 assert.equal(recoveryContracts(data,'late').length,2);
 assert.equal(isRecoveryClient(data.clients.find(c=>c.id==='late')),true);
});

test('archived clients cannot receive new loans, agreements, edits or payments',()=>{
 const data=fixture();
 apply(data,{type:'archiveRecoveryClient',clientId:'late',confirmation:'ARQUIVAR'});
 assert.throws(()=>apply(data,{type:'loan',loan:{clientId:'late',principal:10000,rate:5,n:2,start:'2025-01-10',period:'Mensal'}}),/arquivado/);
 const loan=data.loans.find(x=>x.clientId==='late');
 assert.throws(()=>apply(data,{type:'agreement',loanId:loan.id,amount:10000,n:2,start:'2025-03-10'}));
 assert.throws(()=>apply(data,{type:'editLoan',loan:{id:loan.id,notes:'não editar'}}),/arquivado/);
 const agreement=data.agreements.find(x=>x.clientId==='late');
 assert.throws(()=>apply(data,{type:'editAgreement',agreement:{id:agreement.id,notes:'não editar'}}),/arquivado/);
 assert.throws(()=>apply(data,{type:'payment',agreement:false,loanId:loan.id,installmentId:loan.installments[0].id,amount:10000,date:'2025-01-10',token:'blocked-token'}),/encerrada/);
 assert.equal(data.payments.length,0);
});

test('restore requires confirmation, restores original status and enables operations again',()=>{
 const data=fixture();
 apply(data,{type:'archiveRecoveryClient',clientId:'late',confirmation:'ARQUIVAR'});
 assert.throws(()=>apply(data,{type:'restoreRecoveryClient',clientId:'late',confirmation:'SIM'}));
 apply(data,{type:'restoreRecoveryClient',clientId:'late',confirmation:'RESTAURAR'});
 const client=data.clients.find(c=>c.id==='late');
 assert.equal(client.status,'Ativo');
 assert.equal(isRecoveryClient(client),false);
 assert.equal(operationalPortfolio(data).loans.length,2);
 apply(data,{type:'loan',loan:{clientId:'late',principal:10000,rate:5,n:2,start:'2025-01-10',period:'Mensal'}});
 assert.equal(data.loans.length,3);
 assert.equal(data.audit.filter(x=>x.type==='restoreRecoveryClient').length,1);
});

test('a client that was already blocked remains blocked after archive and restore',()=>{
 const data=fixture();
 data.clients.find(c=>c.id==='late').status='Bloqueado';
 apply(data,{type:'archiveRecoveryClient',clientId:'late',confirmation:'ARQUIVAR'});
 apply(data,{type:'restoreRecoveryClient',clientId:'late',confirmation:'RESTAURAR'});
 assert.equal(data.clients.find(c=>c.id==='late').status,'Bloqueado');
 assert.throws(()=>apply(data,{type:'loan',loan:{clientId:'late',principal:10000,rate:5,n:2,start:'2025-01-10',period:'Mensal'}}),/bloqueado/);
});
