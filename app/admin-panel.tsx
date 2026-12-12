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
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const selected = useMemo(() => loans.find((loan) => loan.id === loanId), [loans, loanId]);
  const clientName = (id: string) => clients.find((client) => client.id === id)?.name || "Cliente não identificado";

  function reset() { setPreview(null); setMessage(""); setError(""); }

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
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível preparar a prévia.");
      setPreview({ ...result, correction });
    } catch (e: any) { setError(e.message || "Falha ao preparar a prévia."); }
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
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível confirmar a correção.");
      setPreview(null); setMessage("Correção salva. Backup confirmado e evento registrado na auditoria.");
      await onSaved();
    } catch (e: any) { setError(e.message || "Falha ao confirmar a correção."); }
    finally { setBusy(false); }
  }

  return <section className="panel" style={{ maxWidth: 900 }}>
    <h2>Administração assistida</h2>
    <div className="panel-body">
      <p>Correções descritivas com prévia, motivo obrigatório, backup anterior e registro de auditoria. Valores financeiros e parcelas não podem ser alterados por esta tela.</p>
      {error && <div className="error" role="alert">{error}</div>}
      {message && <div className="success" role="status">{message}</div>}
      <form onSubmit={prepare}>
        <label style={{ display: "block", marginBottom: 14 }}>Empréstimo
          <select required value={loanId} onChange={(e) => { setLoanId(e.target.value); reset(); const loan = loans.find((item) => item.id === e.target.value); setNotes(loan?.notes || ""); setReferredBy(loan?.referredBy || ""); }}>
            <option value="">Selecione um empréstimo</option>
            {loans.map((loan) => <option key={loan.id} value={loan.id}>{clientName(loan.clientId)} — {money(loan.principal)} — {loan.id}</option>)}
          </select>
        </label>
        {selected && <>
          <div className="preview"><b>Histórico do empréstimo</b><p>Capital: {money(selected.principal)} · Parcelas: {selected.installments?.length || 0} · Cliente: {clientName(selected.clientId)}</p><p>Pagamentos vinculados: {selected.installments?.filter((item: any) => Number(item.paid) > 0).length || 0} parcelas com recebimento.</p></div>
          <label style={{ display: "block", marginBottom: 14 }}>Observações<textarea value={notes} maxLength={4000} onChange={(e) => { setNotes(e.target.value); setPreview(null); }}/></label>
          <label style={{ display: "block", marginBottom: 14 }}>Quem indicou<input value={referredBy} maxLength={150} onChange={(e) => { setReferredBy(e.target.value); setPreview(null); }}/></label>
          <label style={{ display: "block", marginBottom: 14 }}>Motivo da correção *<textarea required minLength={8} maxLength={1000} value={reason} onChange={(e) => { setReason(e.target.value); setPreview(null); }} placeholder="Explique por que esta correção é necessária."/></label>
          <button className="primary" disabled={busy || !reason.trim() || (notes === (selected.notes || "") && referredBy === (selected.referredBy || ""))}>{busy ? "Preparando…" : "Preparar prévia"}</button>
        </>}
      </form>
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
