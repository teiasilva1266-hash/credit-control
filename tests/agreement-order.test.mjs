import test from 'node:test';
import assert from 'node:assert/strict';
import {moduleUrl} from './load-module.mjs';
const {sortAgreements,earliestPending}=await import(await moduleUrl(new URL('../lib/agreement-order.ts',import.meta.url)));
const {nextDueRows}=await import(await moduleUrl(new URL('../lib/dashboard-summary.ts',import.meta.url)));
const {DueList}=await import(await moduleUrl(new URL('../app/due-panel.tsx',import.meta.url)));
import {renderToStaticMarkup} from 'react-dom/server';
const installment=(due,paid=0)=>({due,paid,amount:10000,number:1});
test('agreements sort by Portuguese client names regardless of dates and payment status without mutation',()=>{
 const contracts=[{id:'future',installments:[installment('2026-11-06')]},{id:'old',installments:[installment('2026-12-01'),installment('2026-09-01',2000)]},{id:'paid',installments:[installment('2026-08-01',10000)]},{id:'recent',installments:[installment('2026-10-15')]},{id:'today',installments:[installment('2026-10-16')]}];
 const before=JSON.stringify(contracts);
 assert.deepEqual(sortAgreements(contracts,l=>({future:'Zélia',old:'bruno',paid:'Álvaro',recent:' carla ',today:'Ana'}[l.id])).map(l=>l.id),['paid','today','old','recent','future']);
 assert.equal(earliestPending(contracts[1]).due,'2026-09-01');
 assert.equal(JSON.stringify(contracts),before);
});
test('dashboard displays overdue agreement with visible label and open action, including imported records without kind',()=>{
 const l={id:'agreement',installments:[installment('2026-10-01')]};
 const rows=[{...l.installments[0],l,isAgreement:true,c:{name:'Cliente teste'}}];
 assert.equal(nextDueRows(rows)[0].isAgreement,true);
 const html=renderToStaticMarkup(DueList({rows,date:'2026-10-16',onPay:()=>{},onRemind:()=>{},onOpenContract:()=>{}}));
 assert.match(html,/>ACORDO</);assert.match(html,/Abrir acordo/);assert.match(html,/Venceu em/);
});
