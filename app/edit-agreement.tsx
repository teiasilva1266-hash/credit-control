'use client';
import {useState} from 'react';
import {nextDate,schedule,today} from '../lib/credit';
import {cascadeDates} from '../lib/cascade-dates';
import {protectedAgreementIds} from '../lib/edit-agreement';
const brl=(v:number)=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(v/100);
export default function EditAgreement({agreement,payments,clientName,busy,onSave,onCancel}:{agreement:any,payments:any[],clientName:string,busy:boolean,onSave:(a:any)=>Promise<void>,onCancel:()=>void}){
 const protectedIds=protectedAgreementIds(agreement,payments);
 const locked=agreement.installments.filter((p:any)=>protectedIds.has(p.id));
 const initial=agreement.installments.filter((p:any)=>!protectedIds.has(p.id));
 const [rows,setRows]=useState<any[]>(initial.map((p:any)=>({id:p.id,key:p.id,value:(p.amount/100).toFixed(2),due:p.due,number:p.number}))),[notes,setNotes]=useState(agreement.notes||''),[localError,setLocalError]=useState('');
 const [bulkAmount,setBulkAmount]=useState((initial.reduce((s:number,p:any)=>s+p.amount,0)/100).toFixed(2)),[bulkCount,setBulkCount]=useState(String(initial.length||1)),[bulkStart,setBulkStart]=useState(initial[0]?.due||today());
 const [dueDates,setDueDates]=useState<Record<string,string>>({});
 const closed=['Quitado','Renegociado'].includes(agreement.status);
 const cents=(v:string)=>Math.round(Number(v)*100);
 const lockedTotal=locked.reduce((s:number,p:any)=>s+p.amount,0),paid=agreement.installments.reduce((s:number,p:any)=>s+p.paid,0);
 const total=closed?agreement.principal:lockedTotal+rows.reduce((s,p)=>s+(Number.isFinite(Number(p.value))?cents(p.value):0),0);
 const update=(key:string,field:string,value:string)=>setRows(rows.map(r=>r.key===key?{...r,[field]:value}:r));
 function changeDate(key:string,date:string){
  const max=Math.max(0,...agreement.installments.map((p:any)=>p.number));
  const ordered=[...locked.map((p:any)=>({...p,id:p.id})),...rows.map((r,i)=>({id:r.key,number:r.number||max+i+1,amount:1,paid:0}))].sort((a,b)=>a.number-b.number);
  try{const changes=cascadeDates(ordered,key,date,agreement.period||'Mensal');setRows(rows.map(r=>changes[r.key]?{...r,due:changes[r.key]}:r));setDueDates({...dueDates,...Object.fromEntries(locked.filter((p:any)=>changes[p.id]).map((p:any)=>[p.id,changes[p.id]]))});setLocalError('');}catch{setRows(rows.map(r=>r.key===key?{...r,due:date}:r));if(locked.some((p:any)=>p.id===key))setDueDates({...dueDates,[key]:date});}
 }
 function redistribute(){try{const amount=cents(bulkAmount),n=Number(bulkCount);if(!Number.isSafeInteger(amount)||amount>1e11||!/^\d{4}-\d{2}-\d{2}$/.test(bulkStart)||!Number.isInteger(n)||n<1||n+locked.length>360||amount<n)throw Error('Informe valor e quantidade válidos; cada parcela deve ter pelo menos R$ 0,01.');const generated=schedule(amount,0,n,bulkStart,'Mensal');setRows(generated.map((p:any,i:number)=>({key:rows[i]?.key||crypto.randomUUID(),id:rows[i]?.id,value:(p.amount/100).toFixed(2),due:p.due,number:rows[i]?.number})));setLocalError('');}catch(e:any){setLocalError(e.message)}}
 return <form onSubmit={e=>{e.preventDefault();setLocalError('');void onSave({type:'editAgreement',agreement:{id:agreement.id,notes,...(!closed?{dueDates,installments:rows.map(r=>({...(r.id?{id:r.id}:{}),amount:cents(r.value),due:r.due}))}:{})}})}}>
  <p><b>{clientName}</b></p><p>{closed?'Acordo encerrado: você pode atualizar as observações.':'Altere os vencimentos das parcelas em aberto abaixo. Nas parcelas parcialmente pagas, apenas a data pode mudar; os valores recebidos permanecem preservados.'}</p>
  {localError&&<p className="error" role="alert">{localError}</p>}
  <fieldset disabled={busy} className="agreement-edit-fields">
  {!closed&&<><section className="agreement-redistribute"><h3>Dados do acordo</h3><label>Cliente<input readOnly value={clientName}/></label><p>Dívida original: {brl(agreement.original)} · Valor atual do acordo: {brl(agreement.principal)}</p><div className="form-grid"><label>Valor das parcelas sem pagamentos (R$)<input type="number" step="any" value={bulkAmount} onChange={e=>setBulkAmount(e.target.value)}/></label><label>Nº de parcelas sem pagamentos<input type="number" step="any" value={bulkCount} onChange={e=>setBulkCount(e.target.value)}/></label></div><label>1º vencimento das parcelas sem pagamentos<input type="date" value={bulkStart} onChange={e=>{setBulkStart(e.target.value);if(rows[0])changeDate(rows[0].key,e.target.value)}}/></label><button type="button" onClick={redistribute}>Atualizar parcelas abaixo</button><p>Distribui apenas o valor informado. Parcelas protegidas permanecem como estão. Ao mudar um vencimento, as próximas parcelas em aberto acompanham automaticamente, mês a mês. Parcelas quitadas não mudam. Confira a prévia e clique em Salvar alterações.</p></section>
  {locked.filter((p:any)=>p.paid<p.amount).map((p:any)=><div className="agreement-edit-row" key={p.id}><b>Parcela {p.number} · Pagamento parcial</b><p>Valor: {brl(p.amount)} · Pago: {brl(p.paid)} · Saldo: {brl(p.amount-p.paid)}</p><label>Vencimento da parcela {p.number}<input type="date" required value={dueDates[p.id]??p.due} onChange={e=>changeDate(p.id,e.target.value)}/></label><small>O valor e o pagamento desta parcela estão protegidos.</small></div>)}
  {locked.some((p:any)=>p.paid>=p.amount)&&<details><summary>Parcelas quitadas — histórico preservado</summary>{locked.filter((p:any)=>p.paid>=p.amount).map((p:any)=><p key={p.id}>Parcela {p.number} · {p.due.split('-').reverse().join('/')} · Pago: {brl(p.paid)}</p>)}</details>}
  <h3>Parcelas sem pagamentos ({rows.length})</h3>{rows.map((r,i)=><div className="agreement-edit-row" key={r.key}><b>{r.number?'Parcela '+r.number:'Nova parcela '+(i+1)}</b><div className="form-grid"><label>Valor (R$)<input aria-label={'Valor da parcela '+(i+1)} type="number" min="0.01" max="1000000000" step="0.01" required value={r.value} onChange={e=>update(r.key,'value',e.target.value)}/></label><label>Vencimento<input aria-label={'Vencimento da parcela '+(i+1)} type="date" required value={r.due} onChange={e=>changeDate(r.key,e.target.value)}/></label></div><button type="button" onClick={()=>setRows(rows.filter(p=>p.key!==r.key))}>Remover esta parcela sem pagamento</button></div>)}
  <button type="button" disabled={rows.length+locked.length>=360} onClick={()=>{const last=rows.at(-1);setRows([...rows,{key:crypto.randomUUID(),value:last?.value||'0.01',due:last?.due?nextDate(last.due,1):today()}])}}>Adicionar parcela</button></>}
  <label>Observações<textarea value={notes} maxLength={4000} onChange={e=>setNotes(e.target.value)}/></label>
  <div className="preview"><b>Prévia do acordo</b><p>Total: {brl(total)} · Já pago: {brl(paid)}</p><p>Novo saldo: <b>{brl(total-paid)}</b> · {closed?agreement.installments.length:rows.length+locked.length} parcelas no total</p>{!closed&&<small>O Capital Investido será ajustado pela diferença entre o saldo atual e o novo saldo. Não será criado um pagamento.</small>}</div>
  </fieldset><div className="dialog-actions"><button type="button" disabled={busy} onClick={onCancel}>Cancelar</button><button className="primary" disabled={busy}>{busy?'Salvando…':'Salvar alterações'}</button></div>
 </form>;
}
