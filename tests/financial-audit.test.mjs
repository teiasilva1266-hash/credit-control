import test from 'node:test';
import assert from 'node:assert/strict';
import {moduleUrl} from './load-module.mjs';
const {auditFinancialData}=await import(await moduleUrl(new URL('../lib/financial-audit.ts',import.meta.url)));
const loan=(overrides={})=>({id:'l1',clientId:'c1',principal:100000,rate:10,mode:'Só Juros',status:'Quitado',capitalSettled:false,installments:[{id:'i1',number:1,due:'2026-01-10',amount:10000,capital:0,interest:10000,paid:10000}],...overrides});
test('flags settled interest-only contract without capital proof as pending, preserving principal',()=>{
 const data={clients:[{id:'c1',name:'Elô Pretinha'}],loans:[loan()],agreements:[],payments:[]};
 const before=JSON.stringify(data),result=auditFinancialData(data);
 assert.ok(result.findings.some(x=>x.code==='capital-sem-comprovacao'&&x.status==='pendente'&&x.client==='Elô Pretinha'));
 assert.equal(JSON.stringify(data),before);
});
test('detects impossible installment composition and payment links',()=>{
 const data={clients:[{id:'c1',name:'Ana'}],loans:[loan({status:'Em andamento',installments:[{id:'i1',number:1,due:'2026-01-10',amount:10000,capital:5000,interest:1000,paid:0}]})],agreements:[],payments:[{id:'p1',loanId:'l1',clientId:'c1',installmentId:'missing',amount:10000,date:'2026-01-10',type:'Juros',token:'p1'}]};
 const codes=auditFinancialData(data).findings.map(x=>x.code);
 assert.ok(codes.includes('composicao-parcela'));
 assert.ok(codes.includes('parcela-pagamento-ausente'));
});
test('classifies legacy unlinked historical receipts as uncertain, not confirmed fraud',()=>{
 const data={clients:[{id:'c1',name:'Ana'}],loans:[],agreements:[],payments:[{id:'old',loanId:'missing',clientId:'c1',amount:30000,date:'2025-01-01',type:'Parcela',token:'old',importedHistorical:true}]};
 const f=auditFinancialData(data).findings.find(x=>x.code==='pagamento-sem-contrato');
 assert.equal(f.status,'incerto');
});
test('detects renegotiated loans without an agreement and does not mutate the snapshot',()=>{
 const data={clients:[{id:'c1',name:'Ana'}],loans:[loan({status:'Renegociado'})],agreements:[],payments:[]};
 const before=JSON.stringify(data),result=auditFinancialData(data);
 assert.ok(result.findings.some(x=>x.code==='renegociacao-sem-acordo'&&x.status==='confirmado'));
 assert.equal(JSON.stringify(data),before);
});
