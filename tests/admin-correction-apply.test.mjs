import test from "node:test";
import assert from "node:assert/strict";
import { moduleUrl } from "./load-module.mjs";

const { applyLoanCorrection } = await import(await moduleUrl(new URL("../lib/admin-correction-apply.ts", import.meta.url)));

const dataFixture = () => ({
  clients: [{ id: "client-1", name: "Cliente" }],
  loans: [{ id: "loan-1", clientId: "client-1", principal: 100000, notes: "Antes", referredBy: "A", installments: [{ id: "p1", amount: 50000, paid: 10000 }] }],
  agreements: [],
  payments: [{ id: "pay-1", loanId: "loan-1", amount: 10000 }],
  audit: [],
});

test("applies descriptive correction and appends a traceable audit event", () => {
  const data = dataFixture();
  const result = applyLoanCorrection({
    data, correction: { id: "loan-1", notes: "Observação corrigida" },
    reason: "Ajuste solicitado pelo titular", requestId: "request_123456789",
    actorUid: "owner_uid", backupId: "backup_123", version: 7,
  });
  assert.equal(result.data.loans[0].notes, "Observação corrigida");
  assert.equal(result.data.payments[0].amount, 10000);
  assert.equal(result.data.loans[0].installments[0].paid, 10000);
  assert.equal(result.event.type, "adminLoanCorrection");
  assert.equal(result.event.previousVersion, 7);
  assert.equal(result.event.backupId, "backup_123");
});

test("does not permit financial changes through the metadata confirmation flow", () => {
  const data = dataFixture();
  const before = structuredClone(data);
  assert.throws(() => applyLoanCorrection({
    data, correction: { id: "loan-1", principal: 120000 },
    reason: "Correção de valor conforme contrato", requestId: "request_123456789",
    actorUid: "owner_uid", backupId: "backup_123", version: 7,
  }), /conciliação financeira específica/);
  assert.deepEqual(data, before);
});

test("replayed request id is idempotent and does not append a second event", () => {
  const data = dataFixture();
  const args = {
    data, correction: { id: "loan-1", notes: "Observação corrigida" },
    reason: "Ajuste solicitado pelo titular", requestId: "request_123456789",
    actorUid: "owner_uid", backupId: "backup_123", version: 7,
  };
  applyLoanCorrection(args);
  const replay = applyLoanCorrection(args);
  assert.equal(replay.recovered, true);
  assert.equal(data.audit.length, 1);
});

test("rejects a short request id", () => {
  assert.throws(() => applyLoanCorrection({
    data: dataFixture(), correction: { id: "loan-1", notes: "Observação corrigida" },
    reason: "Ajuste solicitado pelo titular", requestId: "short",
    actorUid: "owner_uid", backupId: "backup_123", version: 7,
  }), /Identificador da operação inválido/);
});
