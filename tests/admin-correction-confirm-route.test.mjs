import test, { after } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { moduleUrl } from "./load-module.mjs";

const { privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});
const uid = "firebase_owner_uid";
process.env.FIREBASE_PROJECT_ID = "credit-control-novo";
process.env.FIREBASE_WEB_API_KEY = "test-web-key";
process.env.CREDIT_CONTROL_ADMIN_UID = uid;
process.env.FIREBASE_SERVICE_ACCOUNT_JSON = JSON.stringify({
  project_id: "credit-control-novo",
  client_email: "firebase-admin@credit-control-novo.iam.gserviceaccount.com",
  private_key: privateKey,
  token_uri: "https://oauth2.googleapis.com/token",
});
const { POST } = await import(await moduleUrl(new URL("../app/api/firebase/admin/loan-correction/confirm/route.ts", import.meta.url)));
const originalFetch = globalThis.fetch;
after(() => {
  globalThis.fetch = originalFetch;
  for (const key of ["FIREBASE_PROJECT_ID", "FIREBASE_WEB_API_KEY", "CREDIT_CONTROL_ADMIN_UID", "FIREBASE_SERVICE_ACCOUNT_JSON"]) delete process.env[key];
});

const initial = {
  clients: [{ id: "client-1", name: "Cliente" }],
  loans: [{ id: "loan-1", clientId: "client-1", principal: 100000, notes: "Antes", referredBy: "A", installments: [{ id: "p1", amount: 50000, paid: 10000 }] }],
  agreements: [],
  payments: [{ id: "pay-1", loanId: "loan-1", amount: 10000 }],
  audit: [],
};
const accountDoc = (data, version, updateTime = "2026-12-12T00:00:00.000Z") => ({
  updateTime,
  fields: {
    data: { stringValue: JSON.stringify(data) },
    version: { integerValue: String(version) },
    backupOwner: { stringValue: uid },
    transferredOut: { booleanValue: false },
  },
});
const request = (body, headers = {}) => new Request("https://app.test/api/firebase/admin/loan-correction/confirm", {
  method: "POST",
  headers: { authorization: "Bearer firebase-id-token", origin: "https://app.test", "content-type": "application/json", ...headers },
  body: JSON.stringify(body),
});

test("confirmation backs up first, preserves financial history, and appends audit", async () => {
  const calls = [];
  let saved;
  globalThis.fetch = async (url, init = {}) => {
    const target = String(url), method = init.method || "GET";
    calls.push({ target, method });
    if (target.includes("identitytoolkit.googleapis.com")) return Response.json({ users: [{ localId: uid, email: "owner@example.test" }] });
    if (target === "https://oauth2.googleapis.com/token") return Response.json({ access_token: "short-token", expires_in: 3600 });
    if (target.includes("/backups/")) return Response.json({ name: target });
    if (target.includes("/documents/accounts/" + uid)) {
      if (method === "GET") return Response.json(accountDoc(saved ?? initial, saved ? 1 : 0));
      if (method === "PATCH" && target.includes("updateMask.fieldPaths=data")) {
        assert.ok(calls.some(call => call.target.includes("/backups/")), "backup must precede account write");
        const fields = JSON.parse(init.body).fields;
        saved = JSON.parse(fields.data.stringValue);
        assert.equal(Number(fields.version.integerValue), 1);
        return Response.json(accountDoc(saved, 1, "2026-12-12T00:01:00.000Z"));
      }
    }
    throw new Error("Unexpected request: " + method + " " + target);
  };

  const response = await POST(request({
    confirm: true, version: 0, requestId: "request_123456789",
    correction: { id: "loan-1", notes: "Observação corrigida" },
    reason: "Ajuste solicitado pelo titular",
  }));
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.version, 1);
  assert.equal(result.data.loans[0].notes, "Observação corrigida");
  assert.equal(result.data.payments[0].amount, 10000);
  assert.equal(result.data.loans[0].installments[0].paid, 10000);
  assert.equal(result.data.audit.length, 1);
  assert.equal(result.backupStatus.state, "verified");
});

test("confirmation rejects financial edits before creating a backup", async () => {
  let backupCalls = 0;
  globalThis.fetch = async (url, init = {}) => {
    const target = String(url), method = init.method || "GET";
    if (target.includes("identitytoolkit.googleapis.com")) return Response.json({ users: [{ localId: uid, email: "owner@example.test" }] });
    if (target === "https://oauth2.googleapis.com/token") return Response.json({ access_token: "short-token", expires_in: 3600 });
    if (target.includes("/backups/")) { backupCalls++; return Response.json({ name: target }); }
    if (target.includes("/documents/accounts/" + uid) && method === "GET") return Response.json(accountDoc(initial, 0));
    throw new Error("Unexpected request: " + method + " " + target);
  };
  const response = await POST(request({
    confirm: true, version: 0, requestId: "request_123456789",
    correction: { id: "loan-1", principal: 120000 },
    reason: "Correção financeira conforme contrato",
  }));
  assert.equal(response.status, 409);
  assert.equal(backupCalls, 0);
});

test("confirmation denies users other than the configured administrator", async () => {
  globalThis.fetch = async (url) => {
    if (String(url).includes("identitytoolkit.googleapis.com")) return Response.json({ users: [{ localId: "different_uid", email: "other@example.test" }] });
    throw new Error("No further calls expected");
  };
  const response = await POST(request({
    confirm: true, version: 0, requestId: "request_123456789",
    correction: { id: "loan-1", notes: "Observação corrigida" },
    reason: "Ajuste solicitado pelo titular",
  }));
  assert.equal(response.status, 403);
});
