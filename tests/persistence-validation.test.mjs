import test from "node:test";
import assert from "node:assert/strict";
import { moduleUrl } from "../tests/load-module.mjs";

const {
  requireOwnerId,
  requireExpectedVersion,
  requireAccountData,
  requireFirestoreDocumentSize,
} = await import(await moduleUrl(new URL("../lib/persistence/validation.ts", import.meta.url)));

test("owner identifiers accept Firebase UID-like values and reject emails/path traversal", () => {
  assert.equal(requireOwnerId("firebase_uid-123"), "firebase_uid-123");
  for (const value of ["", "owner@example.com", "../other-user", "a/b", null, 123]) {
    assert.throws(() => requireOwnerId(value));
  }
});

test("expected account versions are non-negative safe integers", () => {
  assert.equal(requireExpectedVersion(0), 0);
  assert.equal(requireExpectedVersion(12), 12);
  for (const value of [-1, 1.5, Number.MAX_SAFE_INTEGER + 1, "1", null]) {
    assert.throws(() => requireExpectedVersion(value));
  }
});

test("account envelope preserves required arrays and optional agreements/audit", () => {
  const account = { clients: [], loans: [], payments: [] };
  assert.equal(requireAccountData(account), account);
  assert.throws(() => requireAccountData({ clients: [], loans: [] }));
  assert.throws(() => requireAccountData({ clients: [], loans: [], payments: [], audit: {} }));
});

test("Firestore size guard measures UTF-8 bytes and rejects oversized payloads", () => {
  assert.equal(requireFirestoreDocumentSize('{"ok":true}', 20), '{"ok":true}');
  assert.throws(() => requireFirestoreDocumentSize('"ááá"', 5));
});
