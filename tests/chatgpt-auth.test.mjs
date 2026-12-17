import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { moduleUrl } from './load-module.mjs';

const issuer = 'https://credit-control-team.cloudflareaccess.com';
const audience = 'credit-control-test-audience';
const kid = 'credit-control-test-key';
const now = Math.floor(Date.now() / 1000);
const envModule = 'data:text/javascript,' + encodeURIComponent('export const env = globalThis.authTestEnv');
const headersModule = 'data:text/javascript,' + encodeURIComponent('export async function headers(){ return globalThis.authTestHeaders }');
const navigationModule = 'data:text/javascript,' + encodeURIComponent('export function redirect(){ throw new Error("redirect called") }');
const accessMode = { CREDIT_CONTROL_AUTH_MODE: 'cloudflare-access', CF_ACCESS_TEAM_DOMAIN: issuer, CF_ACCESS_AUD: audience };

globalThis.authTestEnv = { ...accessMode };
globalThis.authTestHeaders = new Headers();
const { getChatGPTUser, isCloudflareAccessMode, chatGPTSignOutPath } = await import(await moduleUrl(
  new URL('../app/chatgpt-auth.ts', import.meta.url),
  { 'cloudflare:workers': envModule, 'next/headers': headersModule, 'next/navigation': navigationModule },
));

const pair = await crypto.subtle.generateKey(
  { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
  true, ['sign', 'verify'],
);
const publicJwk = { ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid, alg: 'RS256', use: 'sig' };
const originalFetch = globalThis.fetch;

function configureEnv(value) {
  for (const key of Object.keys(globalThis.authTestEnv)) delete globalThis.authTestEnv[key];
  Object.assign(globalThis.authTestEnv, value);
}
function setHeaders(value) { globalThis.authTestHeaders = new Headers(value); }

before(() => {
  globalThis.fetch = async url => {
    assert.equal(String(url), issuer + '/cdn-cgi/access/certs');
    return Response.json({ keys: [publicJwk] });
  };
});
beforeEach(() => {
  configureEnv(accessMode);
  setHeaders({});
});
after(() => {
  globalThis.fetch = originalFetch;
  delete globalThis.authTestEnv;
  delete globalThis.authTestHeaders;
});

const baseClaims = () => ({
  type: 'app', iss: issuer, aud: [audience], sub: 'stable-cloudflare-subject-123',
  email: 'owner@example.test', exp: now + 300,
});
const b64url = value => Buffer.from(value).toString('base64url');
async function tokenFor(changes = {}, key = pair.privateKey, header = { alg: 'RS256', kid }) {
  const encodedHeader = b64url(JSON.stringify(header));
  const encodedClaims = b64url(JSON.stringify({ ...baseClaims(), ...changes }));
  const input = encodedHeader + '.' + encodedClaims;
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(input));
  return input + '.' + b64url(new Uint8Array(signature));
}
async function authenticate(changes, key, header) {
  setHeaders({ 'cf-access-jwt-assertion': await tokenFor(changes, key, header) });
  return getChatGPTUser();
}
const legacyHeaders = () => ({
  'oai-authenticated-user-id': 'existing-oai-account-id',
  'oai-authenticated-user-email': 'legacy@example.test',
});


test('sign-out uses Cloudflare Access only when that auth mode is explicitly enabled', async () => {
  configureEnv({ CREDIT_CONTROL_AUTH_MODE: 'chatgpt-legacy' });
  assert.equal(isCloudflareAccessMode(), false);
  assert.equal(await chatGPTSignOutPath('/entrar'), '/entrar');

  configureEnv(accessMode);
  setHeaders({ host: 'credit-control-test.example.com' });
  assert.equal(isCloudflareAccessMode(), true);
  assert.equal(await chatGPTSignOutPath('/entrar'), issuer + '/cdn-cgi/access/logout?returnTo=' + encodeURIComponent('https://credit-control-test.example.com/entrar'));
});

test('valid Access JWT preserves cloudflare-access:<sub> identity', async () => {
  assert.equal((await authenticate())?.userId, 'cloudflare-access:stable-cloudflare-subject-123');
  assert.equal((await authenticate({ aud: audience }))?.userId, 'cloudflare-access:stable-cloudflare-subject-123');
});
test('Cloudflare mode denies missing and empty JWTs even with legacy headers', async () => {
  setHeaders(legacyHeaders());
  assert.equal(await getChatGPTUser(), null);
  setHeaders({ ...legacyHeaders(), 'cf-access-jwt-assertion': '   ' });
  assert.equal(await getChatGPTUser(), null);
});
test('Cloudflare mode denies invalid JWT even when legacy headers are present', async () => {
  setHeaders({ ...legacyHeaders(), 'cf-access-jwt-assertion': 'not-a-jwt' });
  assert.equal(await getChatGPTUser(), null);
});
test('Access mode requires issuer and audience configuration and rejects malformed issuer', async () => {
  const token = await tokenFor();
  for (const config of [
    { CREDIT_CONTROL_AUTH_MODE: 'cloudflare-access', CF_ACCESS_TEAM_DOMAIN: issuer },
    { CREDIT_CONTROL_AUTH_MODE: 'cloudflare-access', CF_ACCESS_AUD: audience },
    { ...accessMode, CF_ACCESS_AUD: '  ' },
    { ...accessMode, CF_ACCESS_TEAM_DOMAIN: 'http://credit-control-team.cloudflareaccess.com' },
    { ...accessMode, CF_ACCESS_TEAM_DOMAIN: 'https://credit-control-team.cloudflareaccess.com:8443' },
  ]) {
    configureEnv(config);
    setHeaders({ 'cf-access-jwt-assertion': token });
    assert.equal(await getChatGPTUser(), null);
  }
});
test('rejects wrong issuer, missing audience and audience for another application', async () => {
  assert.equal(await authenticate({ iss: 'https://other-team.cloudflareaccess.com' }), null);
  assert.equal(await authenticate({ aud: undefined }), null);
  assert.equal(await authenticate({ aud: 'another-application' }), null);
});
test('requires valid expiration and validates not-before only when supplied', async () => {
  assert.equal(await authenticate({ exp: now }), null);
  assert.equal(await authenticate({ exp: undefined }), null);
  assert.equal(await authenticate({ exp: 'later' }), null);
  assert.equal((await authenticate())?.email, 'owner@example.test');
  assert.equal(await authenticate({ nbf: now + 60 }), null);
  assert.equal((await authenticate({ nbf: undefined }))?.email, 'owner@example.test');
});
test('requires an app token and non-empty string identity claims', async () => {
  assert.equal(await authenticate({ type: 'org' }), null);
  assert.equal(await authenticate({ sub: '' }), null);
  assert.equal(await authenticate({ email: '' }), null);
  assert.equal(await authenticate({ sub: 123 }), null);
  assert.equal(await authenticate({ email: 123 }), null);
});
test('rejects bad signatures, unsupported algorithms and unknown key IDs', async () => {
  const otherPair = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true, ['sign', 'verify'],
  );
  assert.equal(await authenticate({}, otherPair.privateKey), null);
  assert.equal(await authenticate({}, pair.privateKey, { alg: 'HS256', kid }), null);
  assert.equal(await authenticate({}, pair.privateKey, { alg: 'RS256', kid: 'unknown-key' }), null);
});
test('fails closed when Access signing-key retrieval fails', async () => {
  const otherIssuer = 'https://isolated-team.cloudflareaccess.com';
  configureEnv({ ...accessMode, CF_ACCESS_TEAM_DOMAIN: otherIssuer });
  globalThis.fetch = async () => new Response('unavailable', { status: 503 });
  assert.equal(await authenticate({ iss: otherIssuer }), null);
});
test('legacy mode explicitly preserves the existing ChatGPT identity', async () => {
  configureEnv({ CREDIT_CONTROL_AUTH_MODE: 'chatgpt-legacy' });
  setHeaders({
    ...legacyHeaders(),
    'oai-authenticated-user-full-name': 'Legacy%20Owner',
    'oai-authenticated-user-full-name-encoding': 'percent-encoded-utf-8',
  });
  assert.deepEqual(await getChatGPTUser(), {
    userId: 'existing-oai-account-id', displayName: 'Legacy Owner',
    email: 'legacy@example.test', fullName: 'Legacy Owner',
  });
});
test('legacy mode does not fall through to Cloudflare JWT authentication', async () => {
  configureEnv({ ...accessMode, CREDIT_CONTROL_AUTH_MODE: 'chatgpt-legacy' });
  setHeaders({ 'cf-access-jwt-assertion': await tokenFor() });
  assert.equal(await getChatGPTUser(), null);
});
test('missing mode preserves trusted ChatGPT identity and never enables Access implicitly', async () => {
  configureEnv({});
  setHeaders(legacyHeaders());
  assert.equal((await getChatGPTUser())?.userId, 'existing-oai-account-id');
  setHeaders({ 'cf-access-jwt-assertion': await tokenFor() });
  assert.equal(await getChatGPTUser(), null);
});
test('unknown mode denies both otherwise valid identity paths', async () => {
  configureEnv({ ...accessMode, CREDIT_CONTROL_AUTH_MODE: 'unknown' });
  setHeaders({ ...legacyHeaders(), 'cf-access-jwt-assertion': await tokenFor() });
  assert.equal(await getChatGPTUser(), null);
  setHeaders(legacyHeaders());
  assert.equal(await getChatGPTUser(), null);
});
test('request headers cannot switch the configured authentication mode', async () => {
  configureEnv(accessMode);
  setHeaders({ ...legacyHeaders(), 'x-credit-control-auth-mode': 'chatgpt-legacy' });
  assert.equal(await getChatGPTUser(), null);
  configureEnv({ CREDIT_CONTROL_AUTH_MODE: 'chatgpt-legacy' });
  setHeaders({ ...legacyHeaders(), 'x-credit-control-auth-mode': 'cloudflare-access' });
  assert.equal((await getChatGPTUser())?.userId, 'existing-oai-account-id');
});
test('missing mode retains the existing ChatGPT-hosted identity contract', async () => {
  configureEnv({});
  setHeaders({ ...legacyHeaders(), 'x-credit-control-auth-mode': 'cloudflare-access' });
  assert.equal((await getChatGPTUser())?.userId, 'existing-oai-account-id');
});

