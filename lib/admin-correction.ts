export type LoanCorrectionInput = {
  id: string;
  principal?: number;
  rate?: number;
  n?: number;
  start?: string;
  period?: string;
  system?: string;
  mode?: string;
  initial?: string;
  notes?: string;
  referredBy?: string;
};

const editableFields = ["principal", "rate", "n", "start", "period", "system", "mode", "initial", "notes", "referredBy"] as const;

export function planLoanCorrection(data: any, input: LoanCorrectionInput, reason: string) {
  const why = String(reason ?? "").trim();
  if (why.length < 8 || why.length > 1000) throw new Error("Informe um motivo com 8 a 1.000 caracteres.");
  if (!input || typeof input.id !== "string" || !input.id) throw new Error("Empréstimo inválido.");
  const loan = (data.loans ?? []).find((item: any) => item.id === input.id && !item.deleted);
  if (!loan) throw new Error("Empréstimo não encontrado.");

  const changes = editableFields.flatMap((field) => {
    if (!Object.hasOwn(input, field)) return [];
    const before = loan[field] ?? null;
    const after = input[field] ?? null;
    return Object.is(before, after) ? [] : [{ field, before, after }];
  });
  const unknown = Object.keys(input).filter((key) => key !== "id" && !(editableFields as readonly string[]).includes(key));
  if (unknown.length) throw new Error("Campo não permitido na correção.");

  if (!changes.length) throw new Error("Nenhuma alteração foi proposta.");
  if (changes.some((change) => change.field === "principal" && (typeof change.after !== "number" || !Number.isSafeInteger(change.after) || change.after < 1 || change.after > 1e11))) {
    throw new Error("Valor principal inválido.");
  }
  if (changes.some((change) => change.field === "rate" && (typeof change.after !== "number" || !Number.isFinite(change.after) || change.after < 0 || change.after > 100))) {
    throw new Error("Taxa de juros inválida.");
  }
  if (changes.some((change) => change.field === "n" && (typeof change.after !== "number" || !Number.isInteger(change.after) || change.after < 1 || change.after > 360))) {
    throw new Error("Quantidade de parcelas inválida.");
  }

  const allowed = {
    period: ["Mensal", "Semanal", "Quinzenal"],
    system: ["Simples", "Price", "SAC"],
    mode: ["Parcelas", "Só Juros"],
  } as const;
  for (const change of changes) {
    if (change.field in allowed) {
      const values = allowed[change.field as keyof typeof allowed] as readonly string[];
      if (typeof change.after !== "string" || !values.includes(change.after)) throw new Error("Configuração financeira inválida.");
    }
    if (["start", "initial"].includes(change.field)) {
      if (typeof change.after !== "string" || !/^\\d{4}-\\d{2}-\\d{2}$/.test(change.after) || Number.isNaN(Date.parse(change.after + "T12:00:00Z"))) {
        throw new Error("Data inválida.");
      }
    }
    if (["notes", "referredBy"].includes(change.field) && (typeof change.after !== "string" || change.after.length > (change.field === "notes" ? 4000 : 150))) {
      throw new Error("Texto excede o limite permitido.");
    }
  }

  const paidInstallments = (loan.installments ?? []).filter((item: any) => Number(item.paid) > 0).length;
  const relatedPayments = (data.payments ?? []).filter((item: any) => item.loanId === loan.id).length;
  const agreements = (data.agreements ?? []).filter((item: any) => item.loanId === loan.id && !item.deleted).length;
  const financialChanges = changes.some((change) => ["principal", "rate", "n", "start", "period", "system", "mode"].includes(change.field));

  return {
    operation: "loan-correction-preview" as const,
    loanId: loan.id,
    reason: why,
    changes,
    history: { paidInstallments, relatedPayments, agreements },
    requiresFinancialReview: financialChanges && (paidInstallments > 0 || relatedPayments > 0 || agreements > 0),
    writesData: false as const,
  };
}
