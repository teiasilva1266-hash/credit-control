import test from 'node:test';import assert from 'node:assert/strict';import {moduleUrl} from './load-module.mjs';
const {readApiJson,saveAccount}=await import(await moduleUrl(new URL('../lib/api-client.ts',import.meta.url)));
const {apply}=await import(await moduleUrl(new URL('../lib/credit.ts',import.meta.url)));
const {enrichActivity}=await import(await moduleUrl(new URL('../lib/activity.ts',import.meta.url)));
globalThis.window={};globalThis.sessionStorage={getItem:()=>JSON.stringify({idToken:'test-firebase-token',expiresAt:Date.now()+3600000})};
const token='unique-loan-operation-1234';const action={type:'loan',token,loan:{clientId:'c',principal:10000,rate:10,n:2,start:'2026-11-10',initial:'2026-10-14',period:'Mensal'}};
const empty=()=>({clients:[{id:'c',name:'Cliente',status:'Ativo'}],loans:[],agreements:[],payments:[],audit:[]});
test('HTML errors, login responses and malformed bodies never surface JSON syntax or HTML',async()=>{
 for(const status of [200,401,403,502,503]){await assert.rejects(readApiJson(new Response('<!DOCTYPE html><html>private page</html>',{status,headers:{'Content-Type':'text/html'}})),e=>!e.message.includes('Unexpected token')&&!e.message.includes('<html>')&&(status===401||status===403?e.status===status:true));}
 await assert.rejects(readApiJson(new Response('null')),/incompleta/);
});
test('lost POST response confirms saved loan with one read and never repeats POST',async()=>{
 const data=empty(),calls=[];const fetcher=async(url,init)=>{calls.push(init.method||'GET');if(init.method==='POST'){apply(data,JSON.parse(init.body));return new Response('<!DOCTYPE html>gateway',{status:502})}return Response.json({data,version:1})};
 const result=await saveAccount(fetcher,action,0);assert.deepEqual(calls,['POST','GET']);assert.equal(result.recoveredWrite,true);assert.equal(data.loans.length,1);
});
test('failed write retains latest version for manual retry, authentication and validation are not retried',async()=>{
 let calls=[];const fetcher=async(url,init)=>{calls.push(init.method||'GET');return init.method==='POST'?new Response('<html>offline</html>',{status:503}):Response.json({data:empty(),version:4})};
 await assert.rejects(saveAccount(fetcher,action,3),e=>e.latest.version===4);assert.deepEqual(calls,['POST','GET']);
 for(const status of [400,401,403]){calls=[];await assert.rejects(saveAccount(async(url,init)=>{calls.push(init.method);return Response.json({error:'Falha'},{status})},action,0));assert.deepEqual(calls,['POST']);}
});
test('manual retry of the same creation token preserves one loan and one audit record',()=>{
 const data=empty(),before=structuredClone(data);enrichActivity(before,apply(data,action),action,'owner');const recorded=structuredClone(data);enrichActivity(structuredClone(data),apply(data,action),action,'owner');assert.deepEqual(data,recorded);assert.equal(data.loans.length,1);assert.equal(data.audit.length,1);
 apply(data,{...action,token:'different-creation-token'});assert.equal(data.loans.length,2);
});
