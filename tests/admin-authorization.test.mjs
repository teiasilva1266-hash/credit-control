import test from "node:test";
import assert from "node:assert/strict";
import { moduleUrl } from "./load-module.mjs";

const { isConfiguredAdmin } = await import(await moduleUrl(new URL("../lib/admin-authorization.ts", import.meta.url)));
const owner = { userId: "owner_uid", email: "owner@example.test", displayName: "Owner" };

test("only the server-configured Firebase UID is an administrator", () => {
  assert.equal(isConfiguredAdmin(owner, "owner_uid"), true);
  assert.equal(isConfiguredAdmin(owner, "another_uid"), false);
  assert.equal(isConfiguredAdmin(owner, ""), false);
  assert.equal(isConfiguredAdmin(null, "owner_uid"), false);
});

test("missing server configuration fails closed", () => {
  assert.equal(isConfiguredAdmin(owner, undefined), false);
  assert.equal(isConfiguredAdmin(owner, "  "), false);
});
