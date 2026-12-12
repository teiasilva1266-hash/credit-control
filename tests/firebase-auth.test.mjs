import test, { after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { moduleUrl } from "./load-module.mjs";

process.env.FIREBASE_WEB_API_KEY = "test-web-api-key";
process.env.FIREBASE_PROJECT_ID = "credit-control-novo";

const { getFirebaseUser } = await import(
  await moduleUrl(new URL("../app/firebase-auth.ts", import.meta.url))
);
const originalFetch = globalThis.fetch;
let response;

beforeEach(() => {
  response = Response.json({
    users: [{ localId: "firebase_uid_123", email: "owner@example.test", displayName: "Owner" }],
  });
  globalThis.fetch = async (url, init) => {
    assert.match(String(url), /identitytoolkit\.googleapis\.com\/v1\/accounts:lookup/);
    assert.equal(init.method, "POST");
    assert.deepEqual(JSON.parse(init.body), { idToken: "valid.test.token" });
    return response;
  };
});
after(() => {
  globalThis.fetch = originalFetch;
  delete process.env.FIREBASE_WEB_API_KEY;
  delete process.env.FIREBASE_PROJECT_ID;
});

test("valid Firebase ID token resolves stable UID and profile", async () => {
  const user = await getFirebaseUser(new Request("https://app.test/api", {
    headers: { authorization: "Bearer valid.test.token" },
  }));
  assert.deepEqual(user, {
    userId: "firebase_uid_123",
    email: "owner@example.test",
    displayName: "Owner",
  });
});

test("missing, malformed and oversized bearer tokens fail closed", async () => {
  for (const authorization of [null, "Basic abc", "Bearer ", "Bearer " + "a".repeat(9000)]) {
    const headers = authorization ? { authorization } : {};
    assert.equal(await getFirebaseUser(new Request("https://app.test", { headers })), null);
  }
});

test("lookup errors, disabled users and malformed identities fail closed", async () => {
  response = Response.json({ error: { message: "INVALID_ID_TOKEN" } }, { status: 400 });
  assert.equal(await getFirebaseUser(new Request("https://app.test", {
    headers: { authorization: "Bearer valid.test.token" },
  })), null);

  response = Response.json({ users: [{ localId: "firebase_uid_123", email: "owner@example.test", disabled: true }] });
  assert.equal(await getFirebaseUser(new Request("https://app.test", {
    headers: { authorization: "Bearer valid.test.token" },
  })), null);

  response = Response.json({ users: [{ localId: "../other", email: "owner@example.test" }] });
  assert.equal(await getFirebaseUser(new Request("https://app.test", {
    headers: { authorization: "Bearer valid.test.token" },
  })), null);
});
