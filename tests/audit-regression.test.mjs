import test from 'node:test';
import assert from 'node:assert/strict';
import {moduleUrl} from './load-module.mjs';
const {nextDueRows}=await import(await moduleUrl(new URL('../lib/dashboard-summary.ts',import.meta.url)));
const {dueSummary}=await import(await moduleUrl(new URL('../lib/due-summary.ts',import.meta.url)));
const {readApiJson,saveAccount,ApiError}=await import(await moduleUrl(new URL('../lib/api-client.ts',import.meta.url)));

const loan={id:'test-loan',mode:'Só Juros',installments:[{id:'p1',due:'2026-10-01'},{id:'p2',due:'2026-10-02'},{id:'p3',due:'2026-10-03'}]};
const rows=loan.installments.map((p,i)=>({id:p.id,l:loan,number:i+1,due:p.due,amount:50000,paid:0}));

test('all pending installments remain visible',()=>{
 assert.equal(nextDueRows(rows).length,3);
 assert.deepEqual(dueSummary(rows,'2026-11-09','2026-11-16').overdue,{count:3,amount:150000});
});
test('partial payment reduces outstanding balance',()=>{
 const paid=rows.map((p,i)=>({...p,paid:i===0?20000:0}));
 assert.equal(dueSummary(paid,'2026-11-09','2026-11-16').overdue.amount,130000);
});
test('401, 403 and redirects are classified separately',async()=>{
 const getError=async response=>{try{await readApiJson(response);assert.fail('Expected ApiError')}catch(e){assert.ok(e instanceof ApiError);return e}};
 const a=await getError(new Response('{}',{status:401}));
 const b=await getError(new Response('{}',{status:403}));
 assert.notEqual(a.message,b.message);
 const response=new Response('{}',{status:200});
 Object.defineProperty(response,'redirected',{value:true});
 assert.match((await getError(response)).message,/Redirecionamento/);
});
test('uncertain write reconciles with GET and does not repeat POST',async()=>{
 let posts=0;
 const fetcher=async(_url,options)=>{
  if(options?.method==='POST'){posts++;throw new TypeError('Disconnected')}
  return Response.json({version:2,data:{clients:[],loans:[{creationToken:'test-token'}],payments:[]}});
 };
 const result=await saveAccount(fetcher,{type:'loan',token:'test-token'},1);
 assert.equal(result.recoveredWrite,true);
 assert.equal(posts,1);
});
