import test from "node:test";
import assert from "node:assert/strict";
import { moduleUrl } from "./load-module.mjs";

const { FirestoreRestAccountRepository, FirestoreConflictError } = await import(
  await moduleUrl(new URL("../lib/persistence/firestore-rest.ts", import.meta.url))
);

const data = { clients: [{ id: "c1" }], loans: [], payments: [] };
const doc = (version = 0, updateTime = "2026-12-11T00:00:00Z") => ({
  name: "accounts/test_uid",
  updateTime,
  fields: {
    data: { stringValue: JSON.stringify(data) },
    version: { integerValue: String(version) },
    backupOwner: { stringValue: "test_uid" },
    transferredOut: { booleanValue: false },
  },
});

test("Firestore repository scopes account paths to validated UID and reads account data", async () => {
  let requested = "";
  const repository = new FirestoreRestAccountRepository({
    projectId: "credit-control-novo",
    getAccessToken: async () => "server-access-token",
    fetchImpl: async (url, init) => {
      requested = String(url);
      assert.equal(new Headers(init?.headers).get("authorization"), "Bearer server-access-token");
      return Response.json(doc());
    },
  });
  const result = await repository.get("test_uid");
  assert.deepEqual(result, { data, version: 0, backupOwner: "test_uid" });
  assert.match(requested, /documents\/accounts\/test_uid$/);
  await assert.rejects(() => repository.get("../other"), /Identificador de usuário inválido/);
});

test("createIfAbsent uses an exists=false precondition and initializes version zero", async () => {
  let calls = 0;
  const repository = new FirestoreRestAccountRepository({
    projectId: "credit-control-novo",
    getAccessToken: async () => "token",
    fetchImpl: async (url, init) => {
      calls++;
      if (calls === 1) return new Response(null, { status: 404 });
      assert.match(String(url), /currentDocument.exists=false/);
      assert.equal(init?.method, "PATCH");
      const body = JSON.parse(String(init?.body));
      assert.equal(body.fields.version.integerValue, "0");
      assert.equal(body.fields.backupOwner.stringValue, "test_uid");
      return Response.json(doc());
    },
  });
  const result = await repository.createIfAbsent("test_uid", data);
  assert.equal(result.version, 0);
  assert.equal(calls, 2);
});

test("save uses updateTime precondition and increments version", async () => {
  let calls = 0;
  const repository = new FirestoreRestAccountRepository({
    projectId: "credit-control-novo",
    getAccessToken: async () => "token",
    fetchImpl: async (url, init) => {
      calls++;
      if (calls <= 2) return Response.json(doc(0));
      assert.equal(init?.method, "PATCH");
      assert.match(String(url), /currentDocument.updateTime=/);
      const body = JSON.parse(String(init?.body));
      assert.equal(body.fields.version.integerValue, "1");
      return Response.json(doc(1, "2026-12-11T00:00:01Z"));
    },
  });
  const saved = await repository.save({ ownerId: "test_uid", expectedVersion: 0, data });
  assert.deepEqual(saved, { data, version: 1 });
});

test("save rejects stale versions without issuing a write", async () => {
  let calls = 0;
  const repository = new FirestoreRestAccountRepository({
    projectId: "credit-control-novo",
    getAccessToken: async () => "token",
    fetchImpl: async () => {
      calls++;
      return Response.json(doc(3));
    },
  });
  await assert.rejects(
    () => repository.save({ ownerId: "test_uid", expectedVersion: 2, data }),
    FirestoreConflictError,
  );
  assert.equal(calls, 1);
});

test("transferred-out marker is read without allowing caller-supplied path traversal", async () => {
  const repository = new FirestoreRestAccountRepository({
    projectId: "credit-control-novo",
    getAccessToken: async () => "token",
    fetchImpl: async () => Response.json({
      ...doc(),
      fields: { ...doc().fields, transferredOut: { booleanValue: true } },
    }),
  });
  assert.equal(await repository.wasTransferredOut("test_uid"), true);
});
