import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { moduleUrl } from './load-module.mjs';
const issuer='https://credit-control-team.cloudflareaccess.com', audience='credit-control-test-audience', kid='credit-control-test-key';
const now=Math.floor(Date.now()/1000);
const envModule='data:text/javascript,'+encodeURIComponent('export const env=globalThis.authTestEnv');
const headersModule='data:text/javascript,'+encodeURIComponent('export async function headers(){return globalThis.authTestHeaders}');
const navModule='data:text/javascript,'+encodeURIComponent('export function redirect(){throw Error("redirect")}');
globalThis.authTestEnv={CF_ACCESS_TEAM_DOMAIN:issuer,CF_ACCESS_AUD:audience};globalThis.authTestHeaders=new Headers();
const {getChatGPTUser}=await import(await moduleUrl(new URL('../app/chatgpt-auth.ts',import.meta.url),{'cloudflare:workers':envModule,'next/headers':headersModule,'next/navigation':navModule}));
const pair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
const jwk={...(await crypto.subtle.exportKey('jwk',pair.publicKey)),kid,alg:'RS256',use:'sig'},originalFetch=globalThis.fetch;
before(()=>{globalThis.fetch=async url=>{assert.equal(String(url),issuer+'/cdn-cgi/access/certs');return Response.json({keys:[jwk]})}});
beforeEach(()=>{for(const k of Object.keys(globalThis.authTestEnv))delete globalThis.authTestEnv[k];Object.assign(globalThis.authTestEnv,{CF_ACCESS_TEAM_DOMAIN:issuer,CF_ACCESS_AUD:audience});globalThis.authTestHeaders=new Headers()});
after(()=>{globalThis.fetch=originalFetch;delete globalThis.authTestEnv;delete globalThis.authTestHeaders});
const base=()=>({type:'app',iss:issuer,aud:[audience],sub:'stable-cloudflare-subject-123',email:'owner@example.test',exp:now+300,nbf:now-5});
const b64=s=>Buffer.from(s).toString('base64url');
async function makeToken(changes={},key=pair.privateKey,header={alg:'RS256',kid}){const h=b64(JSON.stringify(header)),p=b64(JSON.stringify({...base(),...changes})),input=h+'.'+p,sig=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',key,new TextEncoder().encode(input));return input+'.'+b64(new Uint8Array(sig))}
async function authenticate(changes,key,header){globalThis.authTestHeaders=new Headers({'cf-access-jwt-assertion':await makeToken(changes,key,header)});return getChatGPTUser()}

test('valid token preserves cloudflare-access:<sub> identity',async()=>{assert.equal((await authenticate())?.userId,'cloudflare-access:stable-cloudflare-subject-123');assert.equal((await authenticate({audience:undefined,aud:audience}))?.userId,'cloudflare-access:stable-cloudflare-subject-123')});
test('required environment fails closed',async()=>{globalThis.authTestHeaders=new Headers({'cf-access-jwt-assertion':await makeToken()});for(const e of [{},{CF_ACCESS_TEAM_DOMAIN:issuer},{CF_ACCESS_AUD:audience},{CF_ACCESS_TEAM_DOMAIN:issuer,CF_ACCESS_AUD:'  '},{CF_ACCESS_TEAM_DOMAIN:'http://credit-control-team.cloudflareaccess.com',CF_ACCESS_AUD:audience},{CF_ACCESS_TEAM_DOMAIN:'https://credit-control-team.cloudflareaccess.com:8443',CF_ACCESS_AUD:audience}]){for(const k of Object.keys(globalThis.authTestEnv))delete globalThis.authTestEnv[k];Object.assign(globalThis.authTestEnv,e);assert.equal(await getChatGPTUser(),null)}});
test('wrong issuer, missing audience and other application audience are rejected',async()=>{assert.equal(await authenticate({iss:'https://other.cloudflareaccess.com'}),null);assert.equal(await authenticate({aud:undefined}),null);assert.equal(await authenticate({aud:'other-app'}),null)});
test('expiration and not-before claims are required and enforced',async()=>{assert.equal(await authenticate({exp:now}),null);assert.equal(await authenticate({exp:undefined}),null);assert.equal(await authenticate({exp:'later'}),null);assert.equal(await authenticate({nbf:now+60}),null);assert.equal(await authenticate({nbf:undefined}),null)});
test('only app tokens with nonempty string subject and email are accepted',async()=>{assert.equal(await authenticate({type:'org'}),null);assert.equal(await authenticate({sub:''}),null);assert.equal(await authenticate({email:''}),null)});
test('bad signatures, unsupported algorithms and unknown keys are rejected',async()=>{const other=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);assert.equal(await authenticate({},other.privateKey),null);assert.equal(await authenticate({},pair.privateKey,{alg:'HS256',kid}),null);assert.equal(await authenticate({},pair.privateKey,{alg:'RS256',kid:'unknown'}),null)});

test('fails closed when the Access key service is unavailable',async()=>{const otherIssuer='https://isolated-team.cloudflareaccess.com';for(const k of Object.keys(globalThis.authTestEnv))delete globalThis.authTestEnv[k];Object.assign(globalThis.authTestEnv,{CF_ACCESS_TEAM_DOMAIN:otherIssuer,CF_ACCESS_AUD:audience});globalThis.fetch=async()=>new Response('unavailable',{status:503});assert.equal(await authenticate({iss:otherIssuer}),null)});

test('keeps the existing ChatGPT-hosted identity path unchanged',async()=>{globalThis.authTestHeaders=new Headers({'oai-authenticated-user-id':'existing-oai-account-id','oai-authenticated-user-email':'legacy@example.test'});assert.deepEqual(await getChatGPTUser(),{userId:'existing-oai-account-id',displayName:'legacy@example.test',email:'legacy@example.test',fullName:null})});
