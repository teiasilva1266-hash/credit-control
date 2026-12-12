import test, { after } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, verify } from "node:crypto";
import { moduleUrl } from "./load-module.mjs";

const { privateKey, publicKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});
process.env.FIREBASE_SERVICE_ACCOUNT_JSON = JSON.stringify({
  project_id: "credit-control-novo",
  client_email: "firebase-admin@credit-control-novo.iam.gserviceaccount.com",
  private_key: privateKey,
  token_uri: "https://oauth2.googleapis.com/token",
});

const { createFirestoreAccessTokenProvider } = await import(
  await moduleUrl(new URL("../app/firebase-service-account.ts", import.meta.url))
);

after(() => {
  delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
});

test("service account provider signs a scoped JWT and caches the OAuth token", async () => {
  let calls = 0;
  const provider = createFirestoreAccessTokenProvider("credit-control-novo", async (url, init) => {
    calls++;
    assert.equal(String(url), "https://oauth2.googleapis.com/token");
    assert.equal(init.method, "POST");
    const form = new URLSearchParams(String(init.body));
    assert.equal(form.get("grant_type"), "urn:ietf:params:oauth:grant-type:jwt-bearer");
    const assertion = form.get("assertion");
    assert.ok(assertion);
    const [headerPart, claimsPart, signaturePart] = assertion.split(".");
    const header = JSON.parse(Buffer.from(headerPart, "base64url").toString());
    const claims = JSON.parse(Buffer.from(claimsPart, "base64url").toString());
    assert.deepEqual(header, { alg: "RS256", typ: "JWT" });
    assert.equal(claims.iss, "firebase-admin@credit-control-novo.iam.gserviceaccount.com");
    assert.equal(claims.scope, "https://www.googleapis.com/auth/datastore");
    assert.equal(claims.aud, "https://oauth2.googleapis.com/token");
    assert.equal(
      verify("RSA-SHA256", Buffer.from(headerPart + "." + claimsPart), publicKey, Buffer.from(signaturePart, "base64url")),
      true,
    );
    return Response.json({ access_token: "temporary-google-token", expires_in: 3600, token_type: "Bearer" });
  });

  assert.equal(await provider(), "temporary-google-token");
  assert.equal(await provider(), "temporary-google-token");
  assert.equal(calls, 1);
});

test("provider rejects malformed credentials and project mismatch before network calls", async () => {
  let calls = 0;
  const provider = createFirestoreAccessTokenProvider("another-project", async () => {
    calls++;
    return Response.json({ access_token: "should-not-exist", expires_in: 3600 });
  });
  await assert.rejects(() => provider(), /não corresponde ao projeto/);
  assert.equal(calls, 0);
});
