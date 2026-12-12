import test from "node:test";
import assert from "node:assert/strict";
import { moduleUrl } from "./load-module.mjs";

const scheduleModule = 'data:text/javascript;base64,' + Buffer.from(`
export function nextDate(start, index, period = "Mensal") {
  const date = new Date(start + "T12:00:00Z");
  if (period === "Mensal") {
    const day = date.getUTCDate();
    date.setUTCDate(1);
    date.setUTCMonth(date.getUTCMonth() + index);
    date.setUTCDate(Math.min(day, new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate()));
  } else date.setUTCDate(date.getUTCDate() + index * (period === "Semanal" ? 7 : 15));
  return date.toISOString().slice(0, 10);
}
export function schedule(principal, rate, n, start, period, system = "Simples", mode = "Parcelas") {
  const capital = Math.floor(principal / n), interestTotal = Math.round(principal * rate / 100 * n);
  return Array.from({ length: n }, (_, i) => {
    const rowCapital = mode === "Só Juros" ? 0 : i === n - 1 ? principal - capital * (n - 1) : capital;
    const interest = Math.floor(interestTotal / n) + (i < interestTotal % n ? 1 : 0);
    return { id: "generated-" + i, number: i + 1, due: nextDate(start, i, period),
      capital: rowCapital, interest, amount: rowCapital + interest, paid: 0 };
  });
}`).toString("base64");
const { planFinancialReconciliation } = await import(await moduleUrl(
  new URL("../lib/admin-financial-reconciliation.ts", import.meta.url),
  { "./credit": scheduleModule },
));

function fixture() {
  return {
    clients: [{ id: "c1", name: "Cliente" }],
    loans: [{
      id: "l1", clientId: "c1", principal: 10000, rate: 10, n: 3, period: "Mensal",
      system: "Simples", mode: "Parcelas", status: "Em andamento",
      installments: [
        { id: "p1", number: 1, due: "2026-01-01", amount: 6000, capital: 5000, interest: 1000, paid: 6000 },
        { id: "p2", number: 2, due: "2026-02-01", amount: 5500, capital: 5000, interest: 500, paid: 5500 },
        { id: "p3", number: 3, due: "2026-03-01", amount: 5000, capital: 5000, interest: 0, paid: 0 },
      ],
    }],
    agreements: [],
    payments: [{
      id: "pay1", loanId: "l1", installmentId: "p1", amount: 6000, interestAmount: 1000,
      touched: [{ id: "p1", paid: 0 }], undo: { before: {}, after: {} },
    }, {
      id: "pay2", loanId: "l1", installmentId: "p2", amount: 5500, interestAmount: 500,
      touched: [{ id: "p2", paid: 0 }], undo: { before: {}, after: {} },
    }],
  };
}
const reason = "Correção conforme contrato assinado";

test("preserves fully received installments and payments while recalculating only the unpaid tail", () => {
  const data = fixture();
  const before = structuredClone(data);
  const plan = planFinancialReconciliation(data, { id: "l1", principal: 12000, rate: 8 }, reason);
  assert.equal(plan.writesData, false);
  assert.equal(plan.requiresExplicitReview, true);
  assert.equal(plan.history.preservedInstallments, 2);
  assert.equal(plan.history.regeneratedInstallments, 1);
  assert.equal(plan.history.relatedPayments, 2);
  assert.equal(plan.after.installments[0].id, "p1");
  assert.equal(plan.after.installments[0].paid, 6000);
  assert.equal(plan.after.installments[1].id, "p2");
  assert.equal(plan.after.installments[1].paid, 5500);
  assert.equal(plan.after.installments[2].id, "p3");
  assert.equal(plan.after.installments[2].paid, 0);
  assert.equal(plan.after.installments[2].capital, 7000);
  assert.deepEqual(data, before, "preview must not mutate the source wallet");
});

test("rejects partial installments instead of double-subtracting their capital", () => {
  const data = fixture();
  data.loans[0].installments[1].paid = 1000;
  assert.throws(() => planFinancialReconciliation(data, { id: "l1", rate: 8 }, reason), /parcialmente paga/);
});

test("rejects non-contiguous paid installments", () => {
  const data = fixture();
  data.loans[0].installments[1].paid = 0;
  data.loans[0].installments[2].paid = 5000;
  assert.throws(() => planFinancialReconciliation(data, { id: "l1", rate: 8 }, reason), /parcialmente paga|fora de sequência/);
});

test("rejects payment totals that do not reconcile with installment receipts", () => {
  const data = fixture();
  data.payments[0].amount = 5000;
  assert.throws(() => planFinancialReconciliation(data, { id: "l1", rate: 8 }, reason), /não conferem/);
});

test("rejects excess capital amortization and linked agreements", () => {
  const amortized = fixture();
  amortized.payments[0].principalAmortized = 100;
  assert.throws(() => planFinancialReconciliation(amortized, { id: "l1", rate: 8 }, reason), /amortização extraordinária/);
  const withAgreement = fixture();
  withAgreement.agreements.push({ id: "a1", loanId: "l1", deleted: false });
  assert.throws(() => planFinancialReconciliation(withAgreement, { id: "l1", rate: 8 }, reason), /acordo vinculado/);
});

test("rejects first due date changes after a receipt", () => {
  const data = fixture();
  assert.throws(() => planFinancialReconciliation(data, { id: "l1", start: "2026-04-01" }, reason), /não pode ser alterado/);
});

test("rejects mode conversion and reducing parcel count below paid history", () => {
  const data = fixture();
  assert.throws(() => planFinancialReconciliation(data, { id: "l1", mode: "Só Juros" }, reason), /conversão contratual/);
  assert.throws(() => planFinancialReconciliation(data, { id: "l1", n: 1 }, reason), /menor que as parcelas/);
});

test("rejects inconsistent installment composition and malformed dates", () => {
  const badComposition = fixture();
  badComposition.loans[0].installments[2].amount = 4999;
  assert.throws(() => planFinancialReconciliation(badComposition, { id: "l1", rate: 8 }, reason), /composição/);
  const badDate = fixture();
  badDate.loans[0].installments[2].due = "2026-02-31";
  assert.throws(() => planFinancialReconciliation(badDate, { id: "l1", rate: 8 }, reason), /vencimento inválido/);
});

test("keeps the principal outstanding for an unpaid Só Juros contract", () => {
  const data = fixture();
  const loan = data.loans[0];
  loan.mode = "Só Juros";
  loan.installments = [
    { id: "j1", number: 1, due: "2026-01-01", amount: 1000, capital: 0, interest: 1000, paid: 0 },
    { id: "j2", number: 2, due: "2026-02-01", amount: 1000, capital: 0, interest: 1000, paid: 0 },
  ];
  loan.n = 2;
  data.payments = [];
  const plan = planFinancialReconciliation(data, { id: "l1", rate: 12 }, reason);
  assert.equal(plan.after.installments.length, 2);
  assert.equal(plan.after.installments[0].capital, 0);
  assert.equal(plan.after.installments[0].interest, 1200);
  assert.equal(plan.after.installments[0].amount, 1200);
});
