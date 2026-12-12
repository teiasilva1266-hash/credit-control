'use client';
import { useMemo, useState } from "react";
import { firebaseFetch } from "../lib/firebase-session";

type Props = { loans: any[]; clients: any[]; version: number; onSaved: () => Promise<void> | void };
const money = (value: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format((value || 0) / 100);

export default function AdminPanel({ loans, clients, version, onSaved }: Props) {
  const [loanId, setLoanId] = useState("");
  const [notes, setNotes] = useState("");
  const [referredBy, setReferredBy] = useState("");
  const [reason, setReason] = useState("");
  const [preview, setPreview] = useState<any>(null);
  const [financialPreview, setFinancialPreview] = useState<any>(null);
  const [principal, setPrincipal] = useState("");
  const [rate, setRate] = useState("");
  const [installmentCount, setInstallmentCount] = useState("");
  const [start, setStart] = useState("");
  const [period, setPeriod] = useState("Mensal");
  const [system, setSystem] = useState("Simples");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const selected = useMemo(() => loans.find((loan) => loan.id === loanId), [loans, loanId]);
  const clientName = (id: string) => clients.find((client) => client.id === id)?.name || "Cliente não identificado";

  function reset() { setPreview(null); setFinancialPreview(null); setMessage(""); setError(""); }

  async function prepare(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setMessage(""); setPreview(null);
    try {
      const correction: any = { id: loanId };
      if (notes !== (selected?.notes || "")) correction.notes = notes;
      if (referredBy !== (selected?.referredBy || "")) correction.referredBy = referredBy;
      const response = await firebaseFetch("/api/firebase/admin/loan-correction", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version, correction, reason }),
      });
      const result: any = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível preparar a prévia.");
      setPreview({ ...result, correction });
    } catch (e: any) { setError(e.message || "Falha ao preparar a prévia."); }
    finally { setBusy(false); }
  }

  async function prepareFinancialPreview(event: React.FormEvent) {
    event.preventDefault(); if (!selected) return;
    setBusy(true); setError(""); setFinancialPreview(null);
    try {
      const correction: any = { id: loanId };
      const nextPrincipal = Math.round(Number(principal) * 100);
      const nextRate = Number(rate);
      const nextCount = Number(installmentCount);
      if (nextPrincipal !== selected.principal) correction.principal = nextPrincipal;
      if (nextRate !== Number(selected.rate ?? 0)) correction.rate = nextRate;
      if (nextCount !== Number(selected.n ?? selected.installments?.length ?? 1)) correction.n = nextCount;
      if (start && start !== (selected.installments?.[0]?.due || "")) correction.start = start;
      if (period !== (selected.period || "Mensal")) correction.period = period;
      if (system !== (selected.system || "Simples")) correction.system = system;
      const response = await firebaseFetch("/api/firebase/admin/loan-reconciliation", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version, correction, reason }),
      });
      const result: any = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível preparar a conciliação.");
      setFinancialPreview(result);
    } catch (e: any) { setError(e.message || "Falha na prévia financeira."); }
    finally { setBusy(false); }
  }

  async function confirm() {
    if (!preview) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await firebaseFetch("/api/firebase/admin/loan-correction/confirm", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          confirm: true, version: preview.version, correction: preview.correction,
          reason, requestId: crypto.randomUUID().replace(/-/g, "_"),
        }),
      });
      const result: any = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível confirmar a correção.");
      setPreview(null); setMessage("Correção salva. Backup confirmado e evento registrado na auditoria.");
      await onSaved();
    } catch (e: any) { setError(e.message || "Falha ao confirmar a correção."); }
    finally { setBusy(false); }
  }

  return <section className="panel" style={{ maxWidth: 900 }}>
    <h2>Administração assistida</h2>
    <div className="panel-body">
      <p>Correções descritivas podem ser confirmadas com backup e auditoria. Correções financeiras nesta tela são somente prévias: não existe gravação financeira liberada.</p>
      {error && <div className="error" role="alert">{error}</div>}
      {message && <div className="success" role="status">{message}</div>}
      <form onSubmit={prepare}>
        <label style={{ display: "block", marginBottom: 14 }}>Empréstimo
          <select required value={loanId} onChange={(e) => { setLoanId(e.target.value); reset(); const loan = loans.find((item) => item.id === e.target.value); setNotes(loan?.notes || ""); setReferredBy(loan?.referredBy || ""); setPrincipal(loan ? String(loan.principal / 100) : ""); setRate(loan ? String(loan.rate ?? 0) : ""); setInstallmentCount(loan ? String(loan.n ?? loan.installments?.length ?? 1) : ""); setStart(loan?.installments?.[0]?.due || ""); setPeriod(loan?.period || "Mensal"); setSystem(loan?.system || "Simples"); }}>
            <option value="">Selecione um empréstimo</option>
            {loans.map((loan) => <option key={loan.id} value={loan.id}>{clientName(loan.clientId)} — {money(loan.principal)} — {loan.id}</option>)}
          </select>
        </label>
        {selected && <>
          <div className="preview"><b>Histórico do empréstimo</b><p>Capital: {money(selected.principal)} · Parcelas: {selected.installments?.length || 0} · Cliente: {clientName(selected.clientId)}</p><p>Pagamentos vinculados: {selected.installments?.filter((item: any) => Number(item.paid) > 0).length || 0} parcelas com recebimento.</p></div>
          <label style={{ display: "block", marginBottom: 14 }}>Observações<textarea value={notes} maxLength={4000} onChange={(e) => { setNotes(e.target.value); setPreview(null); }}/></label>
          <label style={{ display: "block", marginBottom: 14 }}>Quem indicou<input value={referredBy} maxLength={150} onChange={(e) => { setReferredBy(e.target.value); setPreview(null); }}/></label>
          <label style={{ display: "block", marginBottom: 14 }}>Motivo da correção *<textarea required minLength={8} maxLength={1000} value={reason} onChange={(e) => { setReason(e.target.value); setPreview(null); setFinancialPreview(null); }} placeholder="Explique por que esta correção é necessária."/></label>
          <button className="primary" disabled={busy || !reason.trim() || (notes === (selected.notes || "") && referredBy === (selected.referredBy || ""))}>{busy ? "Preparando…" : "Preparar prévia"}</button>
        </>}
      </form>
      {selected && <section className="panel" style={{ marginTop: 24, border: "1px solid var(--line)" }}>
        <h2>Prévia de conciliação financeira</h2>
        <div className="panel-body">
          <p>Simule uma correção contratual. O sistema preserva parcelas já recebidas e só propõe recalcular parcelas futuras. Nenhum dado é gravado.</p>
          <form onSubmit={prepareFinancialPreview}>
            <div className="form-grid">
              <label>Capital corrigido (R$)<input type="number" min="0.01" step="0.01" value={principal} onChange={(e) => { setPrincipal(e.target.value); setFinancialPreview(null); }}/></label>
              <label>Taxa de juros (%)<input type="number" min="0" max="100" step="0.01" value={rate} onChange={(e) => { setRate(e.target.value); setFinancialPreview(null); }}/></label>
              <label>Quantidade total de parcelas<input type="number" min="1" max="360" value={installmentCount} onChange={(e) => { setInstallmentCount(e.target.value); setFinancialPreview(null); }}/></label>
              <label>Primeiro vencimento<input type="date" value={start} onChange={(e) => { setStart(e.target.value); setFinancialPreview(null); }}/></label>
              <label>Periodicidade<select value={period} onChange={(e) => { setPeriod(e.target.value); setFinancialPreview(null); }}><option>Mensal</option><option>Semanal</option><option>Quinzenal</option></select></label>
              <label>Sistema de amortização<select value={system} onChange={(e) => { setSystem(e.target.value); setFinancialPreview(null); }}><option>Simples</option><option>Price</option><option>SAC</option></select></label>
            </div>
            <button className="primary" disabled={busy || !reason.trim()}>{busy ? "Calculando…" : "Calcular prévia financeira"}</button>
          </form>
          {financialPreview && <div className="preview" style={{ marginTop: 16 }}>
            <b>Proposta — não gravada</b>
            <p>Parcelas preservadas: {financialPreview.preview.history.preservedInstallments} · Parcelas futuras recalculadas: {financialPreview.preview.history.regeneratedInstallments} · Pagamentos preservados: {financialPreview.preview.history.relatedPayments}</p>
            <p>Capital anterior: {money(financialPreview.preview.before.principal)} · Capital proposto: {money(financialPreview.preview.after.principal)}</p>
            <div className="table-wrap"><table><thead><tr><th>Parcela</th><th>Vencimento</th><th>Valor proposto</th><th>Recebido preservado</th></tr></thead><tbody>{financialPreview.preview.after.installments.map((item: any) => <tr key={item.id}><td>{item.number}</td><td>{item.due}</td><td>{money(item.amount)}</td><td>{money(item.paid)}</td></tr>)}</tbody></table></div>
            <p><b>Gravação bloqueada:</b> esta prévia ainda não pode ser confirmada. Exige revisão contábil e testes adicionais.</p>
          </div>}
        </div>
      </section>}
      {preview && <div className="preview" style={{ marginTop: 18 }}>
        <b>Confira antes de confirmar</b>
        <p>Versão dos dados: {preview.version}. Esta prévia não alterou a carteira.</p>
        {preview.preview.changes.map((change: any) => <p key={change.field}><b>{change.field === "notes" ? "Observações" : "Quem indicou"}:</b> “{String(change.before ?? "—")}” → “{String(change.after ?? "—")}”</p>)}
        <p>Backup será criado antes da gravação. O motivo e as alterações serão registrados na auditoria.</p>
        <div className="dialog-actions"><button type="button" disabled={busy} onClick={() => setPreview(null)}>Revisar novamente</button><button type="button" className="primary" disabled={busy} onClick={confirm}>{busy ? "Salvando…" : "Confirmar correção"}</button></div>
      </div>}
    </div>
  </section>;
}
