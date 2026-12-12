import test, { after } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { moduleUrl } from "./load-module.mjs";

const { privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});

process.env.FIREBASE_PROJECT_ID = "credit-control-novo";
process.env.FIREBASE_WEB_API_KEY = "test-web-key";
process.env.FIREBASE_SERVICE_ACCOUNT_JSON = JSON.stringify({
  project_id: "credit-control-novo",
  client_email: "firebase-admin@credit-control-novo.iam.gserviceaccount.com",
  private_key: privateKey,
  token_uri: "https://oauth2.googleapis.com/token",
});

const { GET } = await import(await moduleUrl(new URL("../app/api/firebase/data/route.ts", import.meta.url)));
const originalFetch = globalThis.fetch;

after(() => {
  globalThis.fetch = originalFetch;
  delete process.env.FIREBASE_PROJECT_ID;
  delete process.env.FIREBASE_WEB_API_KEY;
  delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
});

test("Firebase data probe reads only the Firebase account and never writes", async () => {
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    const target = String(url);
    calls.push({ target, method: init.method ?? "GET" });
    if (target.includes("identitytoolkit.googleapis.com")) {
      return Response.json({ users: [{ localId: "firebase_uid_1", email: "owner@example.test" }] });
    }
    if (target === "https://oauth2.googleapis.com/token") {
      return Response.json({ access_token: "short-lived-token", expires_in: 3600 });
    }
    if (target.includes("firestore.googleapis.com")) {
      assert.equal(init.method ?? "GET", "GET");
      return new Response(null, { status: 404 });
    }
    throw new Error("Unexpected network target: " + target);
  };

  const response = await GET(new Request("https://app.test/api/firebase/data", {
    headers: { authorization: "Bearer firebase-id-token" },
  }));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    data: { clients: [], loans: [], payments: [] },
    version: 0,
    accountExists: false,
    storage: "firebase-firestore",
  });
  assert.equal(calls.filter(call => call.target.includes("firestore.googleapis.com") && call.method !== "GET").length, 0);
  assert.ok(calls.some(call => call.target.includes("/documents/accounts/firebase_uid_1")));
});

test("Firebase data probe rejects missing ID token before accessing Firestore", async () => {
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return Response.json({ error: "should not be called" }, { status: 401 });
  };
  const response = await GET(new Request("https://app.test/api/firebase/data"));
  assert.equal(response.status, 401);
  assert.equal(calls, 0);
});
