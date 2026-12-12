import test from 'node:test';
import assert from 'node:assert/strict';
import {moduleUrl} from './load-module.mjs';
const {apply,loanBalance}=await import(await moduleUrl(new URL('../lib/credit.ts',import.meta.url)));

test('CEO can delete an agreement with receipts: receipts are reversed and original loan is reactivated',()=>{
 const before={status:'Em andamento',installments:[{id:'p1',number:1,due:'2026-12-10',amount:10000,capital:10000,interest:0,paid:0}]};
 const after={status:'Em andamento',installments:[{id:'p1',number:1,due:'2026-12-10',amount:10000,capital:10000,interest:0,paid:10000}]};
 const data={clients:[{id:'c',name:'Cliente'}],loans:[{id:'l',clientId:'c',status:'Renegociado',previousStatus:'Em andamento',principal:10000,installments:[]}],agreements:[{id:'g',loanId:'l',clientId:'c',status:'Em andamento',installments:structuredClone(after.installments)}],payments:[{id:'pay1',loanId:'g',clientId:'c',agreement:true,amount:10000,type:'Parcela',date:'2026-12-10',undo:{before,after}}],audit:[]};
 apply(data,{type:'archive',entity:'agreement',id:'g'});
 assert.equal(data.agreements[0].deleted,true);
 assert.equal(data.payments[0].deleted,true);
 assert.ok(data.payments[0].reversedAt);
 assert.match(data.payments[0].reversalReason,/Estorno administrativo/);
 assert.equal(data.loans[0].status,'Em andamento');
 assert.equal(data.loans[0].previousStatus,undefined);
 assert.equal(data.audit.at(-1).type,'archive');
});

test('agreement deletion fails atomically when a linked receipt cannot be safely reversed',()=>{
 const data={clients:[{id:'c',name:'Cliente'}],loans:[{id:'l',clientId:'c',status:'Renegociado',previousStatus:'Em andamento',principal:10000,installments:[]}],agreements:[{id:'g',loanId:'l',clientId:'c',status:'Em andamento',installments:[]}],payments:[{id:'pay1',loanId:'g',clientId:'c',agreement:true,amount:10000}],audit:[]};
 const snapshot=structuredClone(data);
 assert.throws(()=>apply(data,{type:'archive',entity:'agreement',id:'g'}));
 assert.deepEqual(data,snapshot);
});

test('CEO can reverse an original-loan receipt after renegotiation without undoing the agreement',()=>{
 const before={status:'Em andamento',installments:[{id:'p1',number:1,due:'2026-12-10',amount:30000,capital:20000,interest:10000,paid:0}]};
 const after={status:'Em andamento',installments:[{id:'p1',number:1,due:'2026-12-10',amount:30000,capital:20000,interest:10000,paid:30000}]};
 const data={clients:[{id:'c',name:'Cliente'}],loans:[{id:'l',clientId:'c',status:'Renegociado',previousStatus:'Em andamento',principal:20000,installments:structuredClone(after.installments)}],agreements:[{id:'g',loanId:'l',clientId:'c',status:'Em andamento',principal:30000,installments:[{id:'g1',number:1,due:'2027-01-10',amount:30000,capital:30000,interest:0,paid:0}]}],payments:[{id:'pay1',loanId:'l',clientId:'c',agreement:false,amount:30000,type:'Parcela',date:'2026-12-10',undo:{before,after}}],audit:[]};
 apply(data,{type:'reversePayment',paymentId:'pay1',reason:'Correção solicitada pelo CEO',confirmation:'ESTORNAR'});
 assert.equal(data.payments[0].deleted,true);
 assert.ok(data.payments[0].reversedAt);
 assert.equal(data.loans[0].status,'Renegociado');
 assert.deepEqual(data.loans[0].installments,before.installments);
 assert.equal(data.agreements[0].deleted,undefined);
 assert.equal(data.agreements[0].installments[0].paid,0);
});

test('CEO reversal after renegotiation still refuses if original installments changed later',()=>{
 const before={status:'Em andamento',installments:[{id:'p1',number:1,due:'2026-12-10',amount:30000,capital:20000,interest:10000,paid:0}]};
 const after={status:'Em andamento',installments:[{id:'p1',number:1,due:'2026-12-10',amount:30000,capital:20000,interest:10000,paid:30000}]};
 const data={clients:[{id:'c',name:'Cliente'}],loans:[{id:'l',clientId:'c',status:'Renegociado',previousStatus:'Em andamento',principal:20000,installments:[{...after.installments[0],amount:31000}]}],agreements:[{id:'g',loanId:'l',clientId:'c',status:'Em andamento',installments:[]}],payments:[{id:'pay1',loanId:'l',clientId:'c',agreement:false,amount:30000,undo:{before,after}}],audit:[]};
 const snapshot=structuredClone(data);
 assert.throws(()=>apply(data,{type:'reversePayment',paymentId:'pay1',reason:'Correção solicitada pelo CEO',confirmation:'ESTORNAR'}),/alteradas depois/);
 assert.deepEqual(data,snapshot);
});

test('CEO restores an archived agreement and re-links the original loan without reviving reversed receipts',()=>{
 const data={clients:[{id:'c',name:'Cliente',document:'12345678901'}],loans:[{id:'l',clientId:'c',status:'Em andamento',principal:10000,installments:[]}],agreements:[{id:'g',loanId:'l',clientId:'c',status:'Em andamento',principal:10000,archivedOriginalStatus:'Em andamento',deleted:true,installments:[{id:'p',number:1,due:'2026-12-10',amount:10000,capital:10000,interest:0,paid:0}]}],payments:[{id:'pay',loanId:'g',agreement:true,amount:10000,deleted:true,reversedAt:'2026-12-12T12:00:00.000Z'}],audit:[]};
 apply(data,{type:'restore',entity:'agreement',id:'g'});
 assert.equal(data.agreements[0].deleted,false);
 assert.equal(data.loans[0].status,'Renegociado');
 assert.equal(data.loans[0].previousStatus,'Em andamento');
 assert.equal(data.payments[0].deleted,true);
 assert.ok(data.payments[0].reversedAt);
 assert.equal(data.agreements[0].archivedOriginalStatus,undefined);
});

test('CEO restores clients and loans, but rejects duplicate documents and missing active owners',()=>{
 const data={clients:[{id:'c',name:'Cliente',document:'12345678901',deleted:true},{id:'other',name:'Outro',document:'12345678901'}],loans:[{id:'l',clientId:'c',deleted:true,status:'Em andamento',installments:[]}],agreements:[],payments:[],audit:[]};
 const snapshot=structuredClone(data);
 assert.throws(()=>apply(data,{type:'restore',entity:'client',id:'c'}),/documento/);
 assert.deepEqual(data,snapshot);
 data.clients[1].deleted=true;
 apply(data,{type:'restore',entity:'client',id:'c'});
 apply(data,{type:'restore',entity:'loan',id:'l'});
 assert.equal(data.clients[0].deleted,false);
 assert.equal(data.loans[0].deleted,false);
});

test('restoring an agreement fails atomically when another active agreement already owns the loan',()=>{
 const data={clients:[{id:'c',name:'Cliente'}],loans:[{id:'l',clientId:'c',status:'Renegociado',previousStatus:'Em andamento',installments:[]}],agreements:[{id:'old',loanId:'l',clientId:'c',deleted:true,archivedOriginalStatus:'Em andamento'},{id:'new',loanId:'l',clientId:'c',deleted:false}],payments:[],audit:[]};
 const snapshot=structuredClone(data);
 assert.throws(()=>apply(data,{type:'restore',entity:'agreement',id:'old'}),/outro acordo ativo/);
 assert.deepEqual(data,snapshot);
});

test('CEO can archive a client with open financial history without changing loans, agreements or receipts',()=>{
 const data={clients:[{id:'c',name:'Cliente',document:'12345678901'}],loans:[{id:'l',clientId:'c',status:'Em andamento',principal:10000,installments:[{id:'p',number:1,due:'2026-12-20',amount:10000,capital:10000,interest:0,paid:0}]}],agreements:[],payments:[],audit:[]};
 const loanBefore=structuredClone(data.loans),paymentsBefore=structuredClone(data.payments);
 apply(data,{type:'archive',entity:'client',id:'c'});
 assert.equal(data.clients[0].deleted,true);
 assert.deepEqual(data.loans,loanBefore);
 assert.deepEqual(data.payments,paymentsBefore);
 assert.equal(loanBalance(data.loans[0]),10000);
 apply(data,{type:'restore',entity:'client',id:'c'});
 assert.equal(data.clients[0].deleted,false);
 assert.equal(loanBalance(data.loans[0]),10000);
});

test('CEO financial adjustment preserves paid installments and receipts and audits new future terms',()=>{
 const paid={id:'paid-1',number:1,due:'2026-12-10',amount:30000,capital:20000,interest:10000,paid:30000};
 const pending={id:'pending-2',number:2,due:'2027-01-10',amount:30000,capital:20000,interest:10000,paid:0};
 const receipt={id:'receipt-1',loanId:'l',clientId:'c',installmentId:'paid-1',amount:30000,date:'2026-12-10',type:'Parcela',token:'receipt-token'};
 const data={clients:[{id:'c',name:'Cliente'}],loans:[{id:'l',clientId:'c',principal:40000,rate:10,period:'Mensal',system:'Simples',mode:'Parcelas',status:'Em andamento',installments:[structuredClone(paid),structuredClone(pending)]}],agreements:[],payments:[structuredClone(receipt)],audit:[]};
 const adjustment={type:'adjustLoan',token:'adjustment-token-0001',loanId:'l',adjustment:{principal:20000,rate:2,n:3,start:'2027-02-10',reason:'Revisão administrativa aprovada'}};\n apply(data,adjustment);
 assert.deepEqual(data.loans[0].installments[0],paid);
 assert.deepEqual(data.payments[0],receipt);
 assert.equal(data.loans[0].principal,20000);
 assert.equal(data.loans[0].rate,2);
 assert.equal(data.loans[0].installments.length,4);
 assert.deepEqual(data.loans[0].installments.slice(1).map(p=>p.due),['2027-02-10','2027-03-10','2027-04-10']);
 assert.equal(data.audit.length,1);
 assert.equal(data.audit[0].type,'adjustLoan');
 assert.equal(data.audit[0].reason,'Revisão administrativa aprovada');
 assert.equal(data.audit[0].before.principal,40000);
 assert.equal(data.audit[0].after.principal,20000);\n const adjusted=structuredClone(data.loans[0]);apply(data,adjustment);assert.deepEqual(data.loans[0],adjusted);assert.equal(data.audit.length,1);
});

test('CEO financial adjustment rejects partial payments, active agreements and invalid reasons atomically',()=>{
 const make=()=>({clients:[{id:'c',name:'Cliente'}],loans:[{id:'l',clientId:'c',principal:40000,rate:10,period:'Mensal',system:'Simples',mode:'Parcelas',status:'Em andamento',installments:[{id:'p1',number:1,due:'2026-12-10',amount:30000,capital:20000,interest:10000,paid:10000},{id:'p2',number:2,due:'2027-01-10',amount:30000,capital:20000,interest:10000,paid:0}]}],agreements:[],payments:[],audit:[]});
 const action={type:'adjustLoan',token:'adjustment-token-0002',loanId:'l',adjustment:{principal:20000,rate:2,n:2,start:'2027-02-10',reason:'Ajuste aprovado'}};
 let data=make(),snapshot=structuredClone(data);assert.throws(()=>apply(data,action),/parcialmente paga/);assert.deepEqual(data,snapshot);
 data=make();data.loans[0].installments[0].paid=30000;data.loans[0].installments[0].amount=30000;data.agreements.push({id:'g',loanId:'l',deleted:false});snapshot=structuredClone(data);assert.throws(()=>apply(data,action),/renegociado/);assert.deepEqual(data,snapshot);
 data=make();data.loans[0].installments[0].paid=30000;snapshot=structuredClone(data);assert.throws(()=>apply(data,{...action,adjustment:{...action.adjustment,reason:'x'}}),/motivo/);assert.deepEqual(data,snapshot);
});
