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
test('archive requires confirmation and preserves contracts and payment history',()=>{
 const data=fixture(),before=JSON.stringify({loans:data.loans,agreements:data.agreements,payments:data.payments});
 assert.throws(()=>apply(data,{type:'archiveRecoveryClient',clientId:'late',confirmation:'SIM'}));
 assert.equal(JSON.stringify({loans:data.loans,agreements:data.agreements,payments:data.payments}),before);
 apply(data,{type:'archiveRecoveryClient',clientId:'late',confirmation:'ARQUIVAR',reason:'Atrasos'});
 const client=data.clients.find(c=>c.id==='late');
 assert.ok(client.recoveryArchivedAt);assert.equal(client.status,'Bloqueado');assert.equal(client.recoveryReason,'Atrasos');
 assert.equal(data.loans.length,2);assert.equal(data.agreements.length,1);assert.equal(data.audit.filter(x=>x.type==='archiveRecoveryClient').length,1);
 apply(data,{type:'archiveRecoveryClient',clientId:'late',confirmation:'ARQUIVAR'});
 assert.equal(data.audit.filter(x=>x.type==='archiveRecoveryClient').length,1);
});
test('archived contracts leave only the operational view and remain recoverable',()=>{
 const data=fixture();apply(data,{type:'archiveRecoveryClient',clientId:'late',confirmation:'ARQUIVAR'});
 const view=operationalPortfolio(data);
 assert.equal(view.loans.length,1);assert.equal(view.loans[0].clientId,'active');assert.equal(view.agreements.length,0);
 assert.equal(data.loans.length,2);assert.equal(data.agreements.length,1);assert.equal(recoveryContracts(data,'late').length,2);
 assert.equal(isRecoveryClient(data.clients.find(c=>c.id==='late')),true);
});
test('archived client cannot create, edit, renegotiate or receive payments',()=>{
 const data=fixture();apply(data,{type:'archiveRecoveryClient',clientId:'late',confirmation:'ARQUIVAR'});
 const loan=data.loans.find(x=>x.clientId==='late'),agreement=data.agreements.find(x=>x.clientId==='late');
 assert.throws(()=>apply(data,{type:'loan',loan:{clientId:'late',principal:10000,rate:5,n:2,start:'2025-01-10',period:'Mensal'}}));
 assert.throws(()=>apply(data,{type:'agreement',loanId:loan.id,amount:10000,n:2,start:'2025-03-10'}));
 assert.throws(()=>apply(data,{type:'editLoan',loan:{id:loan.id,notes:'não editar'}}));
 assert.throws(()=>apply(data,{type:'editAgreement',agreement:{id:agreement.id,notes:'não editar'}}));
 assert.throws(()=>apply(data,{type:'payment',agreement:false,loanId:loan.id,installmentId:loan.installments[0].id,amount:10000,date:'2025-01-10',token:'blocked-token'}));
 assert.equal(data.payments.length,0);
});
test('restore requires confirmation and preserves a previously blocked status',()=>{
 const data=fixture();data.clients.find(c=>c.id==='late').status='Bloqueado';
 apply(data,{type:'archiveRecoveryClient',clientId:'late',confirmation:'ARQUIVAR'});
 assert.throws(()=>apply(data,{type:'restoreRecoveryClient',clientId:'late',confirmation:'SIM'}));
 apply(data,{type:'restoreRecoveryClient',clientId:'late',confirmation:'RESTAURAR'});
 const c=data.clients.find(x=>x.id==='late');assert.equal(c.status,'Bloqueado');assert.equal(isRecoveryClient(c),false);
 assert.equal(operationalPortfolio(data).loans.length,2);assert.equal(loanBalance(data.loans.find(x=>x.clientId==='late'))>0,true);
});
test('editing archived client cannot silently reactivate the record',()=>{
 const data=fixture();apply(data,{type:'archiveRecoveryClient',clientId:'late',confirmation:'ARQUIVAR'});
 const c=data.clients.find(x=>x.id==='late');
 apply(data,{type:'client',client:{...c,status:'Ativo',name:'Nome corrigido'}});
 assert.equal(c.status,'Bloqueado');assert.ok(c.recoveryArchivedAt);
});
