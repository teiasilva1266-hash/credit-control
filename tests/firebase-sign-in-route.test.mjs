import test, { after } from "node:test";
import assert from "node:assert/strict";
import { moduleUrl } from "./load-module.mjs";

process.env.FIREBASE_PROJECT_ID = "credit-control-novo";
process.env.FIREBASE_WEB_API_KEY = "test-web-key";
const { POST } = await import(await moduleUrl(new URL("../app/api/firebase/sign-in/route.ts", import.meta.url)));
const originalFetch = globalThis.fetch;
after(() => {
  globalThis.fetch = originalFetch;
  delete process.env.FIREBASE_PROJECT_ID;
  delete process.env.FIREBASE_WEB_API_KEY;
});

test("Firebase sign-in returns a verified identity and short-lived session tokens", async () => {
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    calls.push(String(url));
    if (String(url).includes("signInWithPassword")) {
      assert.equal(JSON.parse(init.body).email, "owner@example.test");
      return Response.json({ idToken: "firebase-id-token", refreshToken: "refresh-token", expiresIn: "3600", localId: "uid_1" });
    }
    if (String(url).includes("accounts:lookup")) {
      return Response.json({ users: [{ localId: "uid_1", email: "owner@example.test", displayName: "Owner" }] });
    }
    throw new Error("Unexpected request");
  };
  const response = await POST(new Request("https://app.test/api/firebase/sign-in", {
    method: "POST", headers: { origin: "https://app.test", "content-type": "application/json" },
    body: JSON.stringify({ email: " owner@example.test ", password: "secret" }),
  }));
  assert.equal(response.status, 200);
  const value = await response.json();
  assert.equal(value.user.uid, "uid_1");
  assert.equal(value.idToken, "firebase-id-token");
  assert.equal(value.refreshToken, "refresh-token");
  assert.equal(calls.length, 2);
});

test("Firebase sign-in rejects cross-origin and malformed requests before network access", async () => {
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error("must not fetch"); };
  const cross = await POST(new Request("https://app.test/api/firebase/sign-in", {
    method: "POST", headers: { origin: "https://evil.test" }, body: "{}",
  }));
  assert.equal(cross.status, 403);
  const invalid = await POST(new Request("https://app.test/api/firebase/sign-in", {
    method: "POST", headers: { origin: "https://app.test" }, body: JSON.stringify({ email: "a", password: "" }),
  }));
  assert.equal(invalid.status, 400);
  assert.equal(calls, 0);
});
