import test from 'node:test';
import assert from 'node:assert/strict';
import {moduleUrl} from './load-module.mjs';
const {readBackupDownload}=await import(await moduleUrl(new URL('../lib/api-client.ts',import.meta.url)));
test('backup download refuses HTML, expired session, incomplete JSON and preserves complete valid content',async()=>{
 for(const r of [new Response('<!DOCTYPE html>login'),new Response('<html>gateway',{status:502}),Response.json({error:'login'},{status:401}),Response.json({ok:true}),Response.json({clients:[],loans:[],payments:[],agreements:{}})])await assert.rejects(readBackupDownload(r));
 const data={clients:[],loans:[],payments:[],agreements:[],audit:[{id:'a'}],dayClosings:[{id:'b'}]};
 const blob=await readBackupDownload(Response.json(data));assert.deepEqual(JSON.parse(await blob.text()),data);
});
const auth='data:text/javascript,'+encodeURIComponent('export async function getChatGPTUser(){if(globalThis.auditAuthThrows)throw Error("auth unavailable");return globalThis.auditUser}');
const env='data:text/javascript,'+encodeURIComponent('export const env={};');
const route=await import(await moduleUrl(new URL('../app/api/backups/route.ts',import.meta.url),{'../../chatgpt-auth':auth,'cloudflare:workers':env}));
const req=(body='{}',origin='https://example.test')=>new Request('https://example.test/api/backups',{method:'POST',headers:{origin,'Content-Type':'application/json'},body});
test('backup routes contain auth failures as JSON, reject unauthorized access and invalid requests before storage',async()=>{
 globalThis.auditAuthThrows=true;
 for(const r of [await route.GET(new Request('https://example.test/api/backups')),await route.POST(req())]){assert.equal(r.status,503);assert.ok((await r.json()).error);}
 globalThis.auditAuthThrows=false;globalThis.auditUser=null;
 assert.equal((await route.GET(new Request('https://example.test/api/backups'))).status,401);
 globalThis.auditUser={userId:'owner'};
 assert.equal((await route.POST(req('{}','https://unrelated.test'))).status,403);
 for(const body of ['null','{','[]'])assert.equal((await route.POST(req(body))).status,400);
 delete globalThis.auditUser;delete globalThis.auditAuthThrows;
});
