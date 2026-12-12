import test from "node:test";
import assert from "node:assert/strict";
import { moduleUrl } from "./load-module.mjs";

const scheduleModule = 'data:text/javascript;base64,' + Buffer.from(`
export function nextDate(start, index, period = "Mensal") {
  const date = new Date(start + "T12:00:00Z");
  if (period === "Mensal") date.setUTCMonth(date.getUTCMonth() + index);
  else date.setUTCDate(date.getUTCDate() + index * (period === "Semanal" ? 7 : 15));
  return date.toISOString().slice(0, 10);
}
export function schedule(principal, rate, n, start, period, system = "Simples", mode = "Parcelas") {
  const capital = Math.floor(principal / n), interest = Math.round(principal * rate / 100);
  return Array.from({ length: n }, (_, i) => ({
    id: "generated-" + i, number: i + 1, due: nextDate(start, i, period),
    capital: mode === "Só Juros" ? 0 : capital,
    interest, amount: mode === "Só Juros" ? interest : capital + interest, paid: 0,
  }));
}`).toString("base64");
const { planFinancialReconciliation } = await import(await moduleUrl(
  new URL("../lib/admin-financial-reconciliation.ts", import.meta.url),
  { "./credit": scheduleModule },
));

const data = {
  clients: [{ id: "c1", name: "Cliente" }],
  loans: [{
    id: "l1", clientId: "c1", principal: 10000, rate: 10, period: "Mensal",
    system: "Simples", mode: "Parcelas", status: "Em andamento",
    installments: [
      { id: "p1", number: 1, due: "2026-01-01", amount: 6000, capital: 5000, interest: 1000, paid: 6000 },
      { id: "p2", number: 2, due: "2026-02-01", amount: 5500, capital: 5000, interest: 500, paid: 1000 },
      { id: "p3", number: 3, due: "2026-03-01", amount: 5000, capital: 5000, interest: 0, paid: 0 },
    ],
  }],
  agreements: [],
  payments: [{ id: "pay1", loanId: "l1", installmentId: "p1", amount: 6000, interestAmount: 1000 }],
};

test("reconciliation preserves received installments and payments while proposing only future changes", () => {
  const before = structuredClone(data);
  const plan = planFinancialReconciliation(data, { id: "l1", principal: 12000, rate: 8 }, "Correção conforme contrato assinado");
  assert.equal(plan.writesData, false);
  assert.equal(plan.requiresExplicitReview, true);
  assert.equal(plan.history.preservedInstallments, 2);
  assert.equal(plan.history.regeneratedInstallments, 1);
  assert.equal(plan.after.installments[0].id, "p1");
  assert.equal(plan.after.installments[0].paid, 6000);
  assert.equal(plan.after.installments[1].id, "p2");
  assert.equal(plan.after.installments[1].paid, 1000);
  assert.equal(plan.after.installments[2].id, "p3");
  assert.equal(plan.after.installments[2].paid, 0);
  assert.deepEqual(data, before, "preview must not mutate the source wallet");
});

test("reconciliation rejects non-contiguous paid installments", () => {
  const broken = structuredClone(data);
  broken.loans[0].installments[1].paid = 0;
  broken.loans[0].installments[2].paid = 100;
  assert.throws(() => planFinancialReconciliation(broken, { id: "l1", rate: 8 }, "Ajuste contratual documentado"), /fora de sequência/);
});

test("reconciliation rejects linked agreements and mode conversion", () => {
  const withAgreement = structuredClone(data);
  withAgreement.agreements.push({ id: "a1", loanId: "l1", deleted: false });
  assert.throws(() => planFinancialReconciliation(withAgreement, { id: "l1", rate: 8 }, "Ajuste contratual documentado"), /acordo vinculado/);
  assert.throws(() => planFinancialReconciliation(data, { id: "l1", mode: "Só Juros" }, "Ajuste contratual documentado"), /conversão contratual/);
});

test("reconciliation rejects reducing parcel count below preserved history", () => {
  assert.throws(() => planFinancialReconciliation(data, { id: "l1", n: 1 }, "Ajuste contratual documentado"), /menor que as parcelas/);
});
