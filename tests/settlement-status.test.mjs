import test from 'node:test';
import assert from 'node:assert/strict';
import {moduleUrl} from './load-module.mjs';
const {settlementInfo}=await import(await moduleUrl(new URL('../lib/settlement-status.ts',import.meta.url)));
test('classifies paid installments as Quitado and open balance as Em aberto',()=>{
 const paid={id:'a',installments:[{amount:10000,paid:10000}]};
 const open={id:'b',installments:[{amount:10000,paid:5000}]};
 assert.equal(settlementInfo(paid).status,'Quitado');
 assert.equal(settlementInfo(open).status,'Em aberto');
 assert.equal(settlementInfo(open).remaining,5000);
});
test('zero balance without payment evidence stays in Conferir',()=>{
 assert.equal(settlementInfo({id:'c',installments:[]}).status,'Conferir');
});
test('Só Juros receipts never settle capital without explicit proof',()=>{
 const loan={id:'d',mode:'Só Juros',status:'Em andamento',principal:100000,installments:[{amount:30000,paid:30000}]};
 const payments=[{loanId:'d',type:'Juros',amount:30000}];
 assert.equal(settlementInfo(loan,payments).status,'Em aberto');
 assert.equal(settlementInfo(loan,payments).remaining,100000);
});
test('Só Juros capital is settled only by explicit capitalSettled or full Quitação',()=>{
 const loan={id:'e',mode:'Só Juros',principal:100000,installments:[{amount:30000,paid:30000}]};
 assert.equal(settlementInfo({...loan,capitalSettled:true}).status,'Quitado');
 assert.equal(settlementInfo(loan,[{loanId:'e',type:'Quitação',amount:100000}]).status,'Quitado');
 assert.equal(settlementInfo(loan,[{loanId:'e',type:'Quitação',amount:99999}]).status,'Em aberto');
});
test('renegotiated original contract is Conferir rather than a duplicate settled debt',()=>{
 assert.equal(settlementInfo({id:'f',status:'Renegociado',installments:[]},[],false).status,'Conferir');
});
