'use client';
import {useState} from 'react';
import {today,loanBalance} from '../lib/credit';
const brl=(v:number)=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(v/100);
export default function PaymentFields({loan,installment,settle,clientName}:{loan:any,installment:any,settle:boolean,clientName:string}){
 const remaining=settle?loanBalance(loan):installment.amount-installment.paid;
 const [base,setBase]=useState((remaining/100).toFixed(2)),[fee,setFee]=useState('0.00'),[date,setDate]=useState(today()),[daily,setDaily]=useState('0'),[customDays,setCustomDays]=useState(''),[error,setError]=useState('');
 const days=Math.max(0,Math.floor((Date.parse(date+'T12:00:00Z')-Date.parse((installment?.due||date)+'T12:00:00Z'))/86400000));
 const value=(s:string)=>Math.round(Number(s)*100);
 function calculate(){const n=Number(customDays||days),rate=value(daily),total=n*rate;if(!Number.isSafeInteger(n)||n<0||!Number.isSafeInteger(rate)||rate<0||!Number.isSafeInteger(total)||total>1e11){setError('Informe dias e valor diário válidos.');return;}setFee((total/100).toFixed(2));setError('');}
 return <><p><b>{clientName}</b></p><div className="preview">Saldo da {settle?'quitação':'parcela'}: <b>{brl(remaining)}</b></div>
 {loan.mode==='Só Juros'&&settle&&<p>Quitação: capital de <b>{brl(loan.principal)}</b> + juros pendentes de <b>{brl(remaining-loan.principal)}</b>. Confira o total antes de confirmar.</p>}
 <label>Valor recebido para {settle?'quitação':loan.mode==='Só Juros'?'os juros':'a parcela'} (R$)<input autoFocus name="amount" type="number" step="0.01" min="0.01" required readOnly={settle} value={base} onChange={e=>setBase(e.target.value)}/></label>
 <label>Acréscimo por atraso recebido (R$)<input name="lateFee" type="number" min="0" max="1000000000" step="0.01" required value={fee} onChange={e=>setFee(e.target.value)}/></label>
 <p>Informe somente o acréscimo que entrou neste pagamento. Se dispensou a cobrança, deixe zero. Não inclua aqui valores que já fazem parte da parcela cadastrada.</p>
 <label>Forma de recebimento<select name="paymentMethod" required defaultValue="Não informado"><option>Não informado</option><option>Pix</option><option>Dinheiro</option><option>Outros</option></select></label>
 <label>Data do pagamento<input name="date" type="date" required max={today()} value={date} onChange={e=>setDate(e.target.value)}/></label>
 <details><summary>Calcular acréscimo por dias (opcional)</summary><p>Dias desde o vencimento: {Number.isFinite(days)?days:0}. Ajuste os dias cobrados conforme o combinado, inclusive tolerâncias.</p><div className="form-grid"><label>Dias cobrados<input type="number" min="0" step="1" value={customDays} placeholder={String(Number.isFinite(days)?days:0)} onChange={e=>setCustomDays(e.target.value)}/></label><label>Valor combinado por dia (R$)<input type="number" min="0" step="0.01" value={daily} onChange={e=>setDaily(e.target.value)}/></label></div><button type="button" onClick={calculate}>Usar valor calculado</button>{error&&<p className="error" role="alert">{error}</p>}</details>
 <div className="preview"><b>Total recebido: {brl((value(base)||0)+(value(fee)||0))}</b><p>Parcela / quitação: {brl(value(base)||0)} · Acréscimo: {brl(value(fee)||0)}</p><small>O valor recebido quita primeiro esta parcela. Se for maior, o excedente amortiza o capital das parcelas futuras e reduz os juros seguintes. O acréscimo por atraso é registrado à parte.</small></div>
 <label>Observações<textarea name="notes" placeholder="Desconto, tolerância ou detalhe do combinado"/></label>{loan.mode==='Só Juros'&&!settle&&<p>O valor primeiro quita os juros do período. Qualquer excedente reduz o capital e recalcula os próximos juros; se não houver excedente, o capital permanece em aberto.</p>}</>;
}
