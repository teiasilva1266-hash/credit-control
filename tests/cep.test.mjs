import test from 'node:test';import assert from 'node:assert/strict';import {moduleUrl} from './load-module.mjs';
const auth='data:text/javascript,'+encodeURIComponent('export const getChatGPTUser=async()=>globalThis.__cepUser;');globalThis.__cepUser={userId:'owner'};
const {GET}=await import(await moduleUrl(new URL('../app/api/cep/route.ts',import.meta.url),{'../../chatgpt-auth':auth}));
const request=(cep='01001000')=>new Request('https://example.test/api/cep?cep='+encodeURIComponent(cep));
test('CEP lookup returns only address fields and sends no client data to provider',async()=>{
 const original=globalThis.fetch;let calls=[];globalThis.fetch=async(url,options)=>{calls.push({url,options});return Response.json({cep:'01001-000',logradouro:'Praça da Sé',bairro:'Sé',localidade:'São Paulo',uf:'SP',complemento:'lado ímpar'})};
 try{const response=await GET(request()),data=await response.json();assert.equal(response.status,200);assert.deepEqual(data,{cep:'01001000',street:'Praça da Sé',district:'Sé',city:'São Paulo',state:'SP'});assert.equal(calls[0].url,'https://viacep.com.br/ws/01001000/json/');assert.deepEqual(calls[0].options.headers,{Accept:'application/json'});assert.equal(data.number,undefined);assert.equal(data.complement,undefined);}finally{globalThis.fetch=original;}
});
test('authentication and invalid CEP block lookup, invalid responses and outage preserve manual fallback',async()=>{
 const original=globalThis.fetch;let called=0;globalThis.fetch=async()=>{called++;return Response.json({erro:true})};
 try{globalThis.__cepUser=null;assert.equal((await GET(request())).status,401);globalThis.__cepUser={userId:'owner'};for(const cep of ['123','123456789','../secret','01001-000'])assert.equal((await GET(request(cep))).status,400);assert.equal(called,0);assert.equal((await GET(request())).status,404);
 globalThis.fetch=async()=>Response.json({cep:'99999-999',localidade:'Cidade',uf:'SP'});assert.equal((await GET(request())).status,503);
 globalThis.fetch=async()=>{throw Error('timeout')};const response=await GET(request());assert.equal(response.status,503);assert.match((await response.json()).error,/manualmente/);
 }finally{globalThis.fetch=original;globalThis.__cepUser={userId:'owner'};}
});
test('general city CEP permits empty street and neighborhood',async()=>{
 const original=globalThis.fetch;globalThis.fetch=async()=>Response.json({cep:'12345-000',logradouro:'',bairro:'',localidade:'Cidade',uf:'SP'});
 try{const r=await GET(request('12345000'));assert.equal(r.status,200);assert.equal((await r.json()).street,'');}finally{globalThis.fetch=original;}
});
test('existing address, number and complement remain filled when editing a client',async()=>{
 const {default:Fields}=await import(await moduleUrl(new URL('../app/address-fields.tsx',import.meta.url)));const {createElement}=await import('react');const {renderToStaticMarkup}=await import('react-dom/server');const html=renderToStaticMarkup(createElement(Fields,{client:{cep:'01001000',street:'Rua existente',number:'192',complement:'Casa 2',city:'São Paulo',state:'SP'}}));assert.match(html,/value="01001-000"/);assert.match(html,/value="192"/);assert.match(html,/value="Casa 2"/);assert.match(html,/value="Rua existente"/);assert.match(html,/Consultar CEP/);
});
