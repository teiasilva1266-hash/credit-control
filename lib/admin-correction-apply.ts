import { planLoanCorrection, type LoanCorrectionInput } from "./admin-correction";

export function applyLoanCorrection(input: {
  data: any;
  correction: LoanCorrectionInput;
  reason: string;
  requestId: string;
  actorUid: string;
  backupId: string;
  version: number;
}) {
  const { data, correction, reason, requestId, actorUid, backupId, version } = input;
  if (!/^[A-Za-z0-9_-]{16,100}$/.test(requestId)) throw new Error("Identificador da operação inválido.");
  if (!actorUid || !backupId || !Number.isSafeInteger(version) || version < 0) throw new Error("Contexto administrativo inválido.");
  data.audit ??= [];
  if (data.audit.some((event: any) => event.requestId === requestId)) return { data, recovered: true };

  const preview = planLoanCorrection(data, correction, reason);
  // Financial fields can change the amortization schedule and the meaning of
  // historical receipts. Until a dedicated reconciliation/reversal workflow
  // exists, only descriptive metadata can be confirmed here.
  const allowed = new Set(["notes", "referredBy"]);
  if (preview.changes.some((change: any) => !allowed.has(change.field))) {
    throw new Error("Esta correção exige conciliação financeira específica e ainda não pode ser confirmada por esta versão.");
  }

  const loan = data.loans.find((item: any) => item.id === preview.loanId);
  for (const change of preview.changes) loan[change.field] = change.after;
  const event = {
    id: requestId,
    requestId,
    type: "adminLoanCorrection",
    date: new Date().toISOString(),
    actor: actorUid,
    entity: "Empréstimo",
    entityId: loan.id,
    summary: "Correção administrativa de dados descritivos",
    reason: preview.reason,
    changes: preview.changes,
    previousVersion: version,
    backupId,
  };
  data.audit.push(event);
  return { data, recovered: false, event };
}
