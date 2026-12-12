import { schedule, nextDate } from "./credit";

const financialFields = ["principal", "rate", "n", "start", "period", "system", "mode"] as const;
type FinancialField = typeof financialFields[number];

function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T12:00:00Z");
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function safeAmount(value: unknown, label: string): number {
  if (!Number.isSafeInteger(value) || (value as number) < 1 || (value as number) > 1e11) {
    throw new Error(label + " inválido.");
  }
  return value as number;
}

/**
 * Builds a conservative, read-only financial reconciliation proposal.
 * Every installment with a payment is immutable. Only the unpaid tail may
 * be regenerated, and ambiguous/non-contiguous histories are rejected.
 */
export function planFinancialReconciliation(data: any, input: {
  id: string;
  principal?: number;
  rate?: number;
  n?: number;
  start?: string;
  period?: string;
  system?: string;
  mode?: string;
}, reason: string) {
  const why = String(reason ?? "").trim();
  if (why.length < 8 || why.length > 1000) throw new Error("Informe um motivo com 8 a 1.000 caracteres.");
  if (!input || typeof input.id !== "string" || !input.id) throw new Error("Empréstimo inválido.");
  const loan = (data.loans ?? []).find((item: any) => item.id === input.id && !item.deleted);
  if (!loan) throw new Error("Empréstimo não encontrado.");
  if (loan.status === "Renegociado" || (data.agreements ?? []).some((item: any) => item.loanId === loan.id && !item.deleted)) {
    throw new Error("Empréstimo renegociado: concilie o acordo vinculado antes de alterar o contrato original.");
  }
  const unknown = Object.keys(input).filter((key) => key !== "id" && !(financialFields as readonly string[]).includes(key));
  if (unknown.length) throw new Error("Campo não permitido na conciliação financeira.");
  const changes = financialFields.flatMap((field) => Object.hasOwn(input, field) && !Object.is(loan[field] ?? null, input[field] ?? null)
    ? [{ field, before: loan[field] ?? null, after: input[field] }] : []);
  if (!changes.length) throw new Error("Nenhuma alteração financeira foi proposta.");

  const installments = Array.isArray(loan.installments) ? loan.installments : [];\n  const target: any = { ...loan, n: loan.n ?? installments.length, start: loan.start ?? installments[0]?.due };
  for (const change of changes) target[change.field] = change.after;
  safeAmount(target.principal, "Capital");
  if (typeof target.rate !== "number" || !Number.isFinite(target.rate) || target.rate < 0 || target.rate > 100) throw new Error("Taxa de juros inválida.");
  if (!Number.isInteger(target.n) || target.n < 1 || target.n > 360) throw new Error("Quantidade de parcelas inválida.");
  if (!validDate(target.start)) throw new Error("Data inicial inválida.");
  if (!["Mensal", "Semanal", "Quinzenal"].includes(target.period)) throw new Error("Periodicidade inválida.");
  if (!["Simples", "Price", "SAC"].includes(target.system || "Simples")) throw new Error("Sistema de amortização inválido.");
  if (!["Parcelas", "Só Juros"].includes(target.mode || "Parcelas")) throw new Error("Modalidade inválida.");
  if ((target.mode || "Parcelas") !== (loan.mode || "Parcelas")) throw new Error("A troca entre Só Juros e Parcelas exige uma conversão contratual separada.");

  const installments = Array.isArray(loan.installments) ? loan.installments : [];
  if (!installments.length) throw new Error("Contrato sem parcelas para conciliar.");
  const paidIndexes = installments.flatMap((item: any, index: number) => Number(item.paid || 0) > 0 ? [index] : []);
  const lastPaid = paidIndexes.length ? Math.max(...paidIndexes) : -1;
  for (let index = 0; index <= lastPaid; index++) {
    if (Number(installments[index].paid || 0) <= 0) throw new Error("Histórico de pagamentos fora de sequência; revisão manual necessária.");
  }
  if (installments.some((item: any) => Number(item.paid || 0) < 0 || Number(item.paid || 0) > Number(item.amount || 0))) {
    throw new Error("Há parcela com valor recebido inconsistente.");
  }
  const partialIndex = installments.findIndex((item: any) => Number(item.paid || 0) > 0 && Number(item.paid || 0) < Number(item.amount || 0));
  if (partialIndex >= 0 && partialIndex !== lastPaid) throw new Error("Há pagamentos após uma parcela parcialmente paga; revisão manual necessária.");
  const future = installments.slice(lastPaid + 1);
  const paid = installments.slice(0, lastPaid + 1);
  if (target.n < paid.length) throw new Error("A nova quantidade não pode ser menor que as parcelas com recebimento.");
  const relatedPayments = (data.payments ?? []).filter((item: any) => item.loanId === loan.id && !item.deleted && !item.reversedAt);
  if (relatedPayments.some((item: any) => item.agreement)) throw new Error("Há recebimentos de acordo vinculados; revisão manual necessária.");

  const mode = loan.mode || "Parcelas";
  let outstandingCapital: number;
  if (mode === "Só Juros") {
    if (relatedPayments.some((item: any) => item.principalAmortized)) {
      throw new Error("Há amortizações de capital no histórico de Só Juros; revisão manual necessária.");
    }
    outstandingCapital = target.principal;
  } else {
    const remainingCapital = installments.reduce((sum: number, item: any) => {
      const capital = Number(item.capital ?? Math.max(0, Number(item.amount || 0) - Number(item.interest || 0)));
      const interest = Number(item.interest || 0);
      const paidAmount = Number(item.paid || 0);
      if (!Number.isSafeInteger(capital) || capital < 0 || !Number.isSafeInteger(interest) || interest < 0) {
        throw new Error("Composição de capital/juros inválida em uma parcela.");
      }
      const paidCapital = Math.min(capital, Math.max(0, paidAmount - interest));
      return sum + Math.max(0, capital - paidCapital);
    }, 0);
    const outstandingBeforeCorrection = remainingCapital;
    const principalDelta = Number(target.principal) - Number(loan.principal);
    outstandingCapital = outstandingBeforeCorrection + principalDelta;
    const explicitAmortization = relatedPayments.reduce((sum: number, item: any) => sum + Number(item.principalAmortized || 0), 0);
    if (explicitAmortization > 0) {
      // Existing future capital already reflects these amortizations; they are retained in remainingCapital.
      if (relatedPayments.some((item: any) => item.principalAmortized && !item.undo)) {
        throw new Error("Há amortização sem trilha de reversão; revisão manual necessária.");
      }
    }
  }
  if (!Number.isSafeInteger(outstandingCapital) || outstandingCapital < 0 || outstandingCapital > 1e11) {
    throw new Error("O capital corrigido é incompatível com o histórico já recebido.");
  }

  const preservedPaid = paid.map((item: any) => ({ ...item }));
  const preservedPartialCapital = partialIndex >= 0 && mode !== "Só Juros"
    ? Math.max(0, Number(installments[partialIndex].capital ?? (installments[partialIndex].amount - (installments[partialIndex].interest || 0))) -
      Math.min(Number(installments[partialIndex].capital ?? (installments[partialIndex].amount - (installments[partialIndex].interest || 0))), Math.max(0, Number(installments[partialIndex].paid || 0) - Number(installments[partialIndex].interest || 0)))
    : 0;
  const futureCapital = mode === "Só Juros" ? outstandingCapital : Math.max(0, outstandingCapital - preservedPartialCapital);
  const futureCount = target.n - paid.length;
  if (futureCount < 0) throw new Error("Quantidade de parcelas futura inválida.");
  if (futureCount === 0 && futureCapital > 0 && mode !== "Só Juros") throw new Error("Não há parcelas futuras para distribuir o capital restante.");
  let regenerated: any[] = [];
  if (futureCount > 0) {
    if (futureCapital === 0) {
      regenerated = Array.from({ length: futureCount }, (_, index) => ({
        ...future[index], number: paid.length + index + 1, amount: 0, capital: 0, interest: 0, paid: 0,
      }));
    } else {
      const firstFutureDue = changes.some((change) => change.field === "start") ? target.start : (future[0]?.due || target.start);\n      const template = schedule(futureCapital, target.rate, futureCount, firstFutureDue,
        target.period, target.system || "Simples", mode);
      regenerated = template.map((item: any, index: number) => ({
        ...item,
        id: future[index]?.id || item.id,
        number: paid.length + index + 1,
        due: item.due,
        paid: 0,
      }));
    }
  }
  const nextInstallments = [...preservedPaid, ...regenerated];
  const nextLoan = {
    ...loan,
    principal: target.principal,
    rate: target.rate,
    n: target.n,
    period: target.period,
    system: target.system || "Simples",
    mode,
    installments: nextInstallments,
  };
  return {
    operation: "loan-financial-reconciliation-preview" as const,
    loanId: loan.id,
    reason: why,
    changes,
    history: {
      preservedInstallments: preservedPaid.length,
      partialInstallment: partialIndex >= 0 ? installments[partialIndex].id : null,
      regeneratedInstallments: regenerated.length,
      relatedPayments: relatedPayments.length,
      preservedPaymentIds: relatedPayments.map((item: any) => item.id),
    },
    before: { principal: loan.principal, rate: loan.rate, installments: installments.map((item: any) => ({ ...item })) },
    after: { principal: nextLoan.principal, rate: nextLoan.rate, installments: nextInstallments },
    writesData: false as const,
    requiresExplicitReview: true as const,
  };
}
