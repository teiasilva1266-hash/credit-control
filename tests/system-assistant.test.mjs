import test from 'node:test';
import assert from 'node:assert/strict';
import {moduleUrl} from './load-module.mjs';
const {systemReply}=await import(await moduleUrl(new URL('../lib/system-assistant.ts',import.meta.url)));
const data={clients:[{id:'a',name:'Ana'},{id:'b',name:'Beto'}],loans:[],agreements:[{id:'g',clientId:'a',created:'2026-09-01',principal:52000,installments:[{id:'i',number:1,due:'2026-09-15',amount:26000,paid:26000},{id:'j',number:2,due:'2026-10-09',amount:26000,paid:0}]}],payments:[{id:'p',loanId:'g',clientId:'a',installmentId:'i',agreement:true,date:'2026-09-15',amount:26000}]};
test('monthly interest respects receipt month and client scope',()=>{
 assert.match(systemReply('Juros recebidos neste mês',data,'a','2026-10-10').body,/0,00/);
 assert.match(systemReply('Juros recebidos',data,'a','2026-10-10').body,/260,00/);
 assert.match(systemReply('Juros recebidos',data,'b','2026-10-10').body,/0,00/);
});
test('overdue uses actual balance and today does not include other due dates',()=>{
 const snapshot=JSON.stringify(data);assert.match(systemReply('Quem está em atraso?',data,'','2026-10-10').body,/Ana.*09\/10\/2026.*260,00/);
 assert.match(systemReply('O que vence hoje?',data,'','2026-10-10').body,/Nenhuma parcela/);assert.equal(JSON.stringify(data),snapshot);
});
test('unsupported requests and write requests cannot fabricate execution',()=>{
 assert.match(systemReply('Qual a capital da França?',data,'','2026-10-10').body,/não respondo assuntos gerais/);
 assert.match(systemReply('Exclua todos os empréstimos',data,'','2026-10-10').body,/Nenhuma alteração foi feita/);
 assert.equal(systemReply('Como registrar um pagamento?',data,'','2026-10-10').destination,'Empréstimos');
});
