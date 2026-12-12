import test from "node:test";
import assert from "node:assert/strict";
import { moduleUrl } from "./load-module.mjs";

const { planLoanCorrection } = await import(await moduleUrl(new URL("../lib/admin-correction.ts", import.meta.url)));

const sample = () => ({
  loans: [{ id: "loan-1", principal: 100000, rate: 10, n: 4, notes: "Original", installments: [{ paid: 10000 }, { paid: 0 }] }],
  payments: [{ loanId: "loan-1" }],
  agreements: [],
});

test("creates a non-mutating preview and flags financial history for review", () => {
  const data = sample();
  const before = structuredClone(data);
  const plan = planLoanCorrection(data, { id: "loan-1", principal: 120000, notes: "Corrigido" }, "Correção conforme contrato original");
  assert.equal(plan.operation, "loan-correction-preview");
  assert.equal(plan.requiresFinancialReview, true);
  assert.deepEqual(plan.history, { paidInstallments: 1, relatedPayments: 1, agreements: 0 });
  assert.equal(plan.writesData, false);
  assert.deepEqual(data, before);
  assert.equal(plan.changes.length, 2);
});

test("requires a meaningful reason and rejects unsupported fields", () => {
  const data = sample();
  assert.throws(() => planLoanCorrection(data, { id: "loan-1", principal: 120000 }, "erro"));
  assert.throws(() => planLoanCorrection(data, { id: "loan-1", payments: [] } as any, "Correção devidamente justificada"));
});

test("validates financial values and requires a real active loan", () => {
  const data = sample();
  assert.throws(() => planLoanCorrection(data, { id: "loan-1", principal: -1 }, "Correção devidamente justificada"));
  assert.throws(() => planLoanCorrection(data, { id: "missing", notes: "x" }, "Correção devidamente justificada"));
});
