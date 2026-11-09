import test from 'node:test';
import assert from 'node:assert/strict';
import {moduleUrl} from './load-module.mjs';
const {apply}=await import(await moduleUrl(new URL('../lib/credit.ts',import.meta.url)));
const {enrichActivity}=await import(await moduleUrl(new URL('../lib/activity.ts',import.meta.url)));
const {paymentReceipt,receiptText,receiptHtml}=await import(await moduleUrl(new URL('../lib/receipt.ts',import.meta.url)));
const base=()=>({clients:[{id:'c',name:'Ana',document:'12345678901',status:'Ativo'}],loans:[],agreements:[{id:'a',clientId:'c',principal:26000,status:'Em andamento',installments:[{id:'i',number:1,due:'2025-01-08',amount:26000,paid:0}]}],payments:[],audit:[]});
test('receipt records original identity and partial amount without changing calculations; retry has no new audit',()=>{
 const before=base(),action={type:'payment',agreement:true,loanId:'a',installmentId:'i',amount:10000,date:'2025-01-08',token:'once'};
 const financial=apply(structuredClone(before),action),after=enrichActivity(before,structuredClone(financial),action,'owner');
 assert.deepEqual(after.agreements,financial.agreements);assert.equal(after.payments[0].amount,10000);assert.equal(after.audit.length,1);assert.equal(after.audit[0].clientName,'Ana');assert.equal(after.audit[0].actor,'owner');
 after.clients[0].name='Nome alterado';const r=paymentReceipt(after,after.payments[0].id);assert.equal(r.client,'Ana');assert.equal(r.amount,10000);assert.match(receiptText(r),/100,00/);assert.equal(r.legacy,false);
 const retry=enrichActivity(after,apply(structuredClone(after),action),action,'owner');assert.equal(retry.audit.length,1);assert.equal(retry.payments.length,1);
});
test('edits contain before/after values; legacy receipts are explicit and HTML escapes user content',()=>{
 const before=base(),action={type:'client',client:{id:'c',name:'Ana Maria',document:'12345678901',status:'Ativo'}};
 const after=enrichActivity(before,apply(structuredClone(before),action),action,'owner');assert.ok(after.audit[0].changes.some(c=>c.field==='Nome'&&c.before==='Ana'&&c.after==='Ana Maria'));
 after.payments=[{id:'p',clientId:'c',loanId:'a',installmentId:'i',amount:26000,date:'2025-01-08',agreement:true}];assert.equal(paymentReceipt(after,'p').legacy,true);assert.throws(()=>paymentReceipt(after,'missing'));assert.ok(!receiptHtml('<script>alert(1)</script>').includes('<script>'));
});
