import test from 'node:test';
import assert from 'node:assert/strict';
import {nextDueRows} from '../lib/dashboard-summary.ts';
import {dueSummary} from '../lib/due-summary.ts';
import {readApiJson,saveAccount,ApiError} from '../lib/api-client.ts';

const loan={id:'isolated-loan',mode:'Só Juros',installments:[{id:'p1',due:'2026-10-01'},{id:'p2',due:'2026-10-02'},{id:'p3',due:'2026-10-03'}]};
const rows=loan.installments.map((p,i)=>({id:p.id,l:loan,number:i+1,due:p.due,amount:50000,paid:0}));

test('all overdue installments are visible and counted',()=>{
 const visible=nextDueRows(rows);
 assert.equal(visible.length,3);
 assert.deepEqual(visible.map(x=>x.id),['p1','p2','p3']);
 assert.deepEqual(dueSummary(rows,'2026-11-09','2026-11-16').overdue,{count:3,amount:150000});
});
test('partial payment is reflected in outstanding balance',()=>{
 const partiallyPaid=rows.map((p,i)=>({...p,paid:i===0?20000:0}));
 assert.equal(dueSummary(partiallyPaid,'2026-11-09','2026-11-16').overdue.amount,130000);
});
test('401, 403 and redirect have distinct classifications',async()=>{
 const failure=async response=>{try{await readApiJson(response);assert.fail('Expected ApiError')}catch(e){assert.ok(e instanceof ApiError);return e}};
 const unauthorized=await failure(new Response('{}',{status:401}));
 const forbidden=await failure(new Response('{}',{status:403}));
 assert.equal(unauthorized.status,401);
 assert.equal(forbidden.status,403);
 assert.notEqual(unauthorized.message,forbidden.message);
 const redirect=new Response('{}',{status:200});
 Object.defineProperty(redirect,'redirected',{value:true});
 const redirected=await failure(redirect);
 assert.match(redirected.message,/Redirecionamento/);
});
test('unknown POST result is reconciled via GET without replaying POST',async()=>{
 let posts=0,gets=0;
 const fetcher=async (_url,options)=>{
  if(options?.method==='POST'){posts++;throw new TypeError('Network disconnected')}
  gets++;return Response.json({version:2,data:{clients:[],loans:[{creationToken:'abc'}],payments:[]}});
 };
 const result=await saveAccount(fetcher,{type:'loan',token:'abc'},1);
 assert.equal(result.recoveredWrite,true);
 assert.equal(posts,1);
 assert.equal(gets,1);
});
