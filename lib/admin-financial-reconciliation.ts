import { schedule } from "./credit";

const financialFields = ["principal", "rate", "n", "start", "period", "system", "mode"] as const;

function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T12:00:00Z");
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function safeAmount(value: unknown, label: string, allowZero = false): number {
  if (!Number.isSafeInteger(value) || (value as number) < (allowZero ? 0 : 1) || (value as number) > 1e11) {
    throw new Error(label + " inválido.");
  }
  return value as number;
}

/**
 * Produces a read-only proposal. It deliberately rejects ambiguous payment
 * histories: no partial installments, settlements, agreements or excess
 * amortizations are recalculated by this operation.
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

  const installments = Array.isArray(loan.installments) ? loan.installments : [];
  if (!installments.length) throw new Error("Contrato sem parcelas para conciliar.");
  const target: any = { ...loan, n: loan.n ?? installments.length, start: loan.start ?? installments[0]?.due };
  const changes = financialFields.flatMap((field) => Object.hasOwn(input, field) && !Object.is(loan[field] ?? null, input[field] ?? null)
    ? [{ field, before: loan[field] ?? null, after: input[field] }] : []);
  if (!changes.length) throw new Error("Nenhuma alteração financeira foi proposta.");
  for (const change of changes) target[change.field] = change.after;

  safeAmount(target.principal, "Capital");
  if (typeof target.rate !== "number" || !Number.isFinite(target.rate) || target.rate < 0 || target.rate > 100) throw new Error("Taxa de juros inválida.");
  if (!Number.isInteger(target.n) || target.n < 1 || target.n > 360) throw new Error("Quantidade de parcelas inválida.");
  if (!validDate(target.start)) throw new Error("Data inicial inválida.");
  if (!["Mensal", "Semanal", "Quinzenal"].includes(target.period)) throw new Error("Periodicidade inválida.");
  if (!["Simples", "Price", "SAC"].includes(target.system || "Simples")) throw new Error("Sistema de amortização inválido.");
  if (!["Parcelas", "Só Juros"].includes(target.mode || "Parcelas")) throw new Error("Modalidade inválida.");
  const mode = loan.mode || "Parcelas";
  if ((target.mode || "Parcelas") !== mode) throw new Error("A troca entre Só Juros e Parcelas exige uma conversão contratual separada.");

  const normalized = installments.map((item: any, index: number) => {
    const amount = safeAmount(item.amount, `Valor da parcela ${index + 1}`, true);
    const capital = safeAmount(item.capital ?? Math.max(0, amount - Number(item.interest || 0)), `Capital da parcela ${index + 1}`, true);
    const interest = safeAmount(item.interest ?? Math.max(0, amount - capital), `Juros da parcela ${index + 1}`, true);
    const paid = safeAmount(item.paid || 0, `Recebido da parcela ${index + 1}`, true);
    if (capital + interest !== amount) throw new Error("A composição de capital e juros não confere; revisão manual necessária.");
    if (paid !== 0 && paid !== amount) throw new Error("Existe parcela parcialmente paga. A conciliação automática não altera parcelas parciais.");
    if (paid > amount) throw new Error("Há parcela com valor recebido inconsistente.");
    if (!validDate(item.due)) throw new Error("Há parcela com vencimento inválido.");
    return { ...item, amount, capital, interest, paid };
  });

  const paidIndexes = normalized.flatMap((item: any, index: number) => item.paid === item.amount && item.amount > 0 ? [index] : []);
  const lastPaid = paidIndexes.length ? Math.max(...paidIndexes) : -1;
  for (let index = 0; index <= lastPaid; index++) {
    if (normalized[index].paid !== normalized[index].amount || normalized[index].amount === 0) {
      throw new Error("Histórico de pagamentos fora de sequência; revisão manual necessária.");
    }
  }
  if (changes.some((change) => change.field === "start") && lastPaid >= 0) {
    throw new Error("O primeiro vencimento não pode ser alterado depois de recebimentos; ajuste vencimentos futuros em fluxo próprio.");
  }

  const relatedPayments = (data.payments ?? []).filter((item: any) =>
    item.loanId === loan.id && !item.deleted && !item.reversedAt
  );
  if (relatedPayments.some((item: any) => item.agreement || item.type === "Quitação")) {
    throw new Error("Há recebimento de acordo ou quitação total no histórico; revisão manual necessária.");
  }
  if (mode === "Só Juros" && (lastPaid >= 0 || relatedPayments.length > 0)) {
    throw new Error("Contratos Só Juros com recebimentos exigem conciliação específica; nenhum histórico foi alterado.");
  }
  if (relatedPayments.some((item: any) => Number(item.principalAmortized || 0) > 0)) {
    throw new Error("Há amortização extraordinária de capital no histórico; use a conciliação específica de amortizações.");
  }

  if (relatedPayments.length) {
    const paidByInstallment = new Map<string, number>();
    const interestByInstallment = new Map<string, number>();
    for (const payment of relatedPayments) {
      if (!payment.installmentId || !Array.isArray(payment.touched) ||
          !payment.touched.some((entry: any) => entry.id === payment.installmentId) ||
          !payment.undo) {
        throw new Error("Há pagamento sem vínculo completo e trilha de reversão; revisão manual necessária.");
      }
      const installment = normalized.find((item: any) => item.id === payment.installmentId);
      if (!installment) throw new Error("Há pagamento vinculado a parcela inexistente.");
      const base = safeAmount(payment.baseAmount ?? payment.amount, "Valor do pagamento", true);
      const interest = safeAmount(payment.interestAmount ?? 0, "Juros recebidos", true);
      paidByInstallment.set(payment.installmentId, (paidByInstallment.get(payment.installmentId) || 0) + base);
      interestByInstallment.set(payment.installmentId, (interestByInstallment.get(payment.installmentId) || 0) + interest);
    }
    for (const item of normalized) {
      const recorded = paidByInstallment.get(item.id) || 0;
      if (recorded !== item.paid) {
        throw new Error("Os pagamentos registrados não conferem com o total recebido da parcela; revisão manual necessária.");
      }
      const recordedInterest = interestByInstallment.get(item.id) || 0;
      if (recordedInterest > item.interest || recordedInterest > recorded) {
        throw new Error("Os juros recebidos não conferem com a composição da parcela; revisão manual necessária.");
      }
    }
  }

  const paid = normalized.slice(0, lastPaid + 1).map((item: any) => ({ ...item }));
  const future = normalized.slice(lastPaid + 1);
  if (target.n < paid.length) throw new Error("A nova quantidade não pode ser menor que as parcelas com recebimento.");
  const futureCount = target.n - paid.length;
  const outstandingBeforeCorrection = mode === "Só Juros" ? Number(loan.principal) : normalized.reduce((sum: number, item: any) => {
    const paidCapital = item.paid === item.amount ? item.capital : 0;
    return sum + item.capital - paidCapital;
  }, 0);
  const principalDelta = Number(target.principal) - Number(loan.principal);
  const outstandingCapital = outstandingBeforeCorrection + principalDelta;
  if (!Number.isSafeInteger(outstandingCapital) || outstandingCapital < 0 || outstandingCapital > 1e11) {
    throw new Error("O capital corrigido é incompatível com o histórico já recebido.");
  }
  if (futureCount === 0 && outstandingCapital > 0 && mode !== "Só Juros") {
    throw new Error("Não há parcelas futuras para distribuir o capital restante.");
  }

  let regenerated: any[] = [];
  if (futureCount > 0) {
    if (outstandingCapital === 0) {
      regenerated = Array.from({ length: futureCount }, (_, index) => ({
        ...(future[index] || {}), number: paid.length + index + 1,
        amount: 0, capital: 0, interest: 0, paid: 0,
      }));
    } else {
      const firstFutureDue = future[0]?.due || target.start;
      const template = schedule(outstandingCapital, target.rate, futureCount, firstFutureDue,
        target.period, target.system || "Simples", mode);
      regenerated = template.map((item: any, index: number) => ({
        ...item,
        id: future[index]?.id || item.id,
        number: paid.length + index + 1,
        paid: 0,
      }));
    }
  }

  const nextInstallments = [...paid, ...regenerated];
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
      preservedInstallments: paid.length,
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
