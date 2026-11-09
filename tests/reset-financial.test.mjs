import test from 'node:test';
import assert from 'node:assert/strict';
import {moduleUrl} from './load-module.mjs';
const {apply}=await import(await moduleUrl(new URL('../lib/credit.ts',import.meta.url)));
const base=()=>({clients:[{id:'client',name:'Cliente'}],loans:[{id:'loan'}],agreements:[{id:'agreement'}],payments:[{id:'payment',amount:26000}],audit:[{id:'old',type:'payment'}]});
test('reset requires explicit confirmation and leaves data untouched on rejection',()=>{const d=base(), before=structuredClone(d);assert.throws(()=>apply(d,{type:'resetFinancial'}),/ZERAR/);assert.deepEqual(d,before)});
test('reset clears only financial records, preserves clients and history, and does not touch another account',()=>{const d=base(),other=base(),original=structuredClone(other);apply(d,{type:'resetFinancial',confirmation:'ZERAR',owner:'other'});assert.deepEqual(d.clients,original.clients);for(const k of ['loans','agreements','payments'])assert.deepEqual(d[k],[]);assert.deepEqual(d.audit[0],original.audit[0]);assert.equal(d.audit.at(-1).type,'resetFinancial');assert.deepEqual(other,original)});
