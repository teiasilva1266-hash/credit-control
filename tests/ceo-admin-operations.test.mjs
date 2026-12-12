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
