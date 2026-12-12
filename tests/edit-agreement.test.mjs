import test from 'node:test';import assert from 'node:assert/strict';
import {moduleUrl} from './load-module.mjs';
const {apply,loanBalance}=await import(await moduleUrl(new URL('../lib/credit.ts',import.meta.url)));
const {enrichActivity}=await import(await moduleUrl(new URL('../lib/activity.ts',import.meta.url)));
const {receivedInterest}=await import(await moduleUrl(new URL('../lib/received-interest.ts',import.meta.url)));
const {creditForecast}=await import(await moduleUrl(new URL('../lib/forecast.ts',import.meta.url)));
function setup(){return {clients:[{id:'c',name:'Cliente'}],loans:[{id:'l',status:'Renegociado',principal:100000,installments:[]}],agreements:[{id:'g',loanId:'l',clientId:'c',principal:90000,original:100000,status:'Em andamento',mode:'Parcelas',kind:'Acordo',period:'Mensal',created:'2026-01-01',notes:'Original',sourceRecord:{id:'original'},installments:[{id:'p1',number:1,due:'2026-01-10',amount:30000,capital:30000,interest:0,paid:30000},{id:'p2',number:2,due:'2026-02-10',amount:30000,capital:30000,interest:0,paid:10000},{id:'p3',number:3,due:'2026-03-10',amount:30000,capital:30000,interest:0,paid:0}]}],payments:[{id:'pay1',token:'a',loanId:'g',agreement:true,amount:30000,type:'Parcela',installmentId:'p1',touched:[{id:'p1',paid:0}]},{id:'pay2',token:'b',loanId:'g',agreement:true,amount:10000,type:'Parcela',installmentId:'p2',touched:[{id:'p2',paid:0}]}],audit:[]};}
test('edits unpaid schedule, preserves receipts and partial/full paid rows; capital equals new remaining balance',()=>{
 const d=setup(),before=structuredClone(d),oldBalance=loanBalance(d.agreements[0]);const action={type:'editAgreement',agreement:{id:'g',notes:'Corrigido',installments:[{id:'p3',due:'2026-03-20',amount:40000},{due:'2026-04-20',amount:20000}]}};
 enrichActivity(before,apply(d,action),action,'owner');const g=d.agreements[0];
 assert.equal(g.principal,120000);assert.equal(loanBalance(g),80000);assert.equal(loanBalance(g)-oldBalance,30000);assert.equal(loanBalance(d.loans[0]),0);
 assert.deepEqual(g.installments.slice(0,2),before.agreements[0].installments.slice(0,2));assert.deepEqual(d.payments,before.payments);assert.deepEqual(d.loans,before.loans);assert.equal(g.id,'g');assert.equal(g.loanId,'l');assert.equal(g.clientId,'c');assert.deepEqual(g.sourceRecord,before.agreements[0].sourceRecord);
 assert.equal(receivedInterest(d.payments,d.loans,d.agreements),40000);assert.equal(creditForecast(d.loans,d.agreements).months.find(m=>m.month==='2026-03').agreements,40000);
 assert.equal(d.audit[0].summary,'Acordo editado');assert.equal(d.audit[0].clientName,'Cliente');assert.ok(d.audit[0].changes.some(c=>c.field==='Parcelas e vencimentos'));assert.ok(d.audit[0].changes.some(c=>c.field==='Valor principal'));
});
test('removing unpaid installments reduces only pending capital, does not generate a payment',()=>{const d=setup();apply(d,{type:'editAgreement',agreement:{id:'g',installments:[]}});assert.equal(d.agreements[0].principal,60000);assert.equal(loanBalance(d.agreements[0]),20000);assert.equal(d.payments.length,2);});
test('rejects touching paid rows, duplicates, unknown IDs, invalid money/dates and account reassignment atomically',()=>{
 for(const input of [{id:'g',clientId:'other'},{id:'g',installments:[{id:'p1',due:'2026-03-10',amount:1}]},{id:'g',installments:[{id:'p2',due:'2026-03-10',amount:1}]},{id:'g',installments:[{id:'unknown',due:'2026-03-10',amount:1}]},{id:'g',installments:[{id:'p3',due:'2026-03-10',amount:1},{id:'p3',due:'2026-04-10',amount:2}]},{id:'g',installments:[{due:'2026-02-30',amount:1}]},{id:'g',installments:[{due:'2026-03-10',amount:0}]},{id:'g',installments:[{due:'2026-03-10',amount:1.5}]},{id:'g',installments:[{due:'2026-03-10',amount:1,paid:0}]}]){const d=setup(),before=structuredClone(d);assert.throws(()=>apply(d,{type:'editAgreement',agreement:input}));assert.deepEqual(d,before);}
});
test('closed agreements allow notes only; archived agreements cannot be edited',()=>{const d=setup();d.agreements[0].status='Quitado';const before=structuredClone(d.agreements[0]);apply(d,{type:'editAgreement',agreement:{id:'g',notes:'Observação'}});assert.deepEqual(d.agreements[0],{...before,notes:'Observação'});assert.throws(()=>apply(d,{type:'editAgreement',agreement:{id:'g',installments:[]}}));d.agreements[0].deleted=true;assert.throws(()=>apply(d,{type:'editAgreement',agreement:{id:'g',notes:'x'}}));});
test('all unpaid agreement requires a schedule; additions remain payable and preserve cent-level totals',()=>{
 const d=setup();d.payments=[];d.agreements[0].installments.forEach(p=>p.paid=0);assert.throws(()=>apply(d,{type:'editAgreement',agreement:{id:'g',installments:[]}}));
 apply(d,{type:'editAgreement',agreement:{id:'g',installments:[{id:'p3',due:'2026-03-10',amount:3333},{due:'2026-02-10',amount:3334}]}});
 const g=d.agreements[0];assert.equal(g.principal,6667);assert.equal(g.installments[0].due,'2026-02-10');assert.equal(new Set(g.installments.map(p=>p.id)).size,2);
 apply(d,{type:'payment',agreement:true,loanId:'g',installmentId:g.installments[0].id,amount:1000,date:'2026-02-10',token:'new'});assert.equal(loanBalance(g),5667);assert.equal(receivedInterest(d.payments,d.loans,d.agreements),1000);
});
test('rescheduling a partially paid installment preserves all money and receipts and audits the date',()=>{
 const d=setup(),before=structuredClone(d),action={type:'editAgreement',agreement:{id:'g',dueDates:{p2:'2026-04-15',p3:'2026-05-15'}}};
 enrichActivity(before,apply(d,action),action,'owner');
 assert.equal(d.agreements[0].installments.find(p=>p.id==='p2').due,'2026-04-15');
 assert.equal(d.agreements[0].installments.find(p=>p.id==='p2').paid,10000);
 assert.equal(loanBalance(d.agreements[0]),loanBalance(before.agreements[0]));
 assert.equal(d.agreements[0].principal,before.agreements[0].principal);assert.deepEqual(d.payments,before.payments);
 assert.ok(d.audit[0].changes.some(c=>c.field==='Parcelas e vencimentos'));
 for(const dueDates of [{p1:'2026-04-15'},{p2:'2026-02-30'},{foreign:'2026-04-15'}]){const original=setup(),snapshot=structuredClone(original);assert.throws(()=>apply(original,{type:'editAgreement',agreement:{id:'g',dueDates}}));assert.deepEqual(original,snapshot);}
});
test('edit screen shows prefilled agreement fields and editable partial-payment due date',async()=>{
 const {default:Form}=await import(await moduleUrl(new URL('../app/edit-agreement.tsx',import.meta.url)));
 const {createElement}=await import('react');const {renderToStaticMarkup}=await import('react-dom/server');const d=setup();
 const html=renderToStaticMarkup(createElement(Form,{agreement:d.agreements[0],payments:d.payments,clientName:'Cliente',busy:false,onSave:async()=>{},onCancel:()=>{}}));
 assert.match(html,/Dados do acordo/);assert.match(html,/Vencimento da parcela 2/);assert.match(html,/value="2026-02-10"/);assert.match(html,/value="300.00"/);assert.match(html,/Salvar alterações/);
});

test('deleting a paid agreement transfers its receipts to the original loan without duplicating payments',()=>{
 const d=setup();
 d.loans[0].installments=[
  {id:'orig1',number:1,due:'2026-01-10',amount:50000,capital:45000,interest:5000,paid:0},
  {id:'orig2',number:2,due:'2026-02-10',amount:50000,capital:50000,interest:0,paid:0}
 ];
 d.loans[0].previousStatus='Em andamento';
 const originalPayments=d.payments.length;
 apply(d,{type:'archive',entity:'agreement',id:'g'});
 assert.equal(d.agreements[0].deleted,true);
 assert.equal(d.loans[0].status,'Em andamento');
 assert.equal(d.loans[0].installments[0].paid,40000);
 assert.equal(loanBalance(d.loans[0]),60000);
 assert.equal(d.payments.length,originalPayments);
 assert.ok(d.payments.every(p=>p.loanId==='l'&&p.agreement===false&&p.sourceAgreementId==='g'));
 assert.equal(d.payments.find(p=>p.id==='pay1').interestAmount,5000);
 assert.equal(d.payments.find(p=>p.id==='pay2').interestAmount,5000);
 assert.equal(receivedInterest(d.payments,d.loans,d.agreements),10000);
});
test('does not delete a paid agreement if its receipts exceed the original loan balance',()=>{
 const d=setup();
 d.loans[0].installments=[{id:'orig1',number:1,due:'2026-01-10',amount:20000,capital:20000,interest:0,paid:0}];
 const before=structuredClone(d);
 assert.throws(()=>apply(d,{type:'archive',entity:'agreement',id:'g'}),/ultrapassam o saldo/);
 assert.deepEqual(d,before);
});
