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
const { POST } = await import(await moduleUrl(new URL("../app/api/firebase/data/route.ts", import.meta.url)));
const originalFetch = globalThis.fetch;
after(() => {
  globalThis.fetch = originalFetch;
  delete process.env.FIREBASE_PROJECT_ID;
  delete process.env.FIREBASE_WEB_API_KEY;
  delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
});

test("Firebase writes require a pre-write backup and update only the authenticated owner", async () => {
  const calls = [];
  const uid = "firebase_uid_1";
  const initial = { clients: [], loans: [], payments: [] };
  const accountDoc = (data, version, updateTime = "2026-12-12T00:00:00.000Z") => ({
    name: `projects/credit-control-novo/databases/(default)/documents/accounts/${uid}`,
    updateTime,
    fields: {
      data: { stringValue: JSON.stringify(data) },
      version: { integerValue: String(version) },
      backupOwner: { stringValue: uid },
      transferredOut: { booleanValue: false },
    },
  });
  globalThis.fetch = async (url, init = {}) => {
    const target = String(url);
    const method = init.method || "GET";
    calls.push({ target, method });
    if (target.includes("identitytoolkit.googleapis.com")) {
      return Response.json({ users: [{ localId: uid, email: "owner@example.test" }] });
    }
    if (target === "https://oauth2.googleapis.com/token") {
      return Response.json({ access_token: "short-lived-token", expires_in: 3600 });
    }
    if (target.includes("/documents/accounts/") && target.includes("/backups/")) {
      assert.equal(method, "PATCH");
      return Response.json({ name: target });
    }
    if (target.includes("/documents/accounts/${uid}")) {
      if (method === "GET") {
        const previous = calls.filter(c => c.target.includes("/backups/"));
        return Response.json(accountDoc(initial, 0));
      }
      if (method === "PATCH" && target.includes("currentDocument.exists=false")) {
        return Response.json(accountDoc(initial, 0));
      }
      if (method === "PATCH" && target.includes("updateMask.fieldPaths=data")) {
        assert.ok(calls.some(c => c.target.includes("/backups/")), "backup must be stored before account update");
        const body = JSON.parse(init.body);
        const next = JSON.parse(body.fields.data.stringValue);
        assert.equal(next.clients[0].name, "Cliente Teste");
        return Response.json(accountDoc(next, 1, "2026-12-12T00:01:00.000Z"));
      }
    }
    throw new Error("Unexpected request: " + method + " " + target);
  };

  const response = await POST(new Request("https://app.test/api/firebase/data", {
    method: "POST",
    headers: {
      authorization: "Bearer firebase-id-token",
      origin: "https://app.test",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      type: "client", version: 0,
      client: { name: "Cliente Teste", document: "12345678901", status: "Ativo" },
    }),
  }));
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.version, 1);
  assert.equal(result.data.clients[0].name, "Cliente Teste");
  assert.equal(result.backupStatus.state, "verified");
  const backupIndex = calls.findIndex(c => c.target.includes("/backups/"));
  const updateIndex = calls.findIndex(c => c.method === "PATCH" && c.target.includes("updateMask.fieldPaths=data"));
  assert.ok(backupIndex >= 0 && updateIndex > backupIndex);
});

test("Firebase write route rejects requests without a valid Firebase identity", async () => {
  let calls = 0;
  globalThis.fetch = async () => { calls++; return Response.json({ users: [] }); };
  const response = await POST(new Request("https://app.test/api/firebase/data", {
    method: "POST",
    headers: { origin: "https://app.test", "content-type": "application/json" },
    body: JSON.stringify({ type: "client", version: 0, client: {} }),
  }));
  assert.equal(response.status, 401);
  assert.equal(calls, 0);
});
