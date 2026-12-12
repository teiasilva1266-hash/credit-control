'use client';
import {useState} from 'react';
import {creditForecast} from '../lib/forecast';
import {receivedInterest} from '../lib/received-interest';
import {uniquePayments} from '../lib/payments';
import {reconcilePortfolio,reconciliationCsv} from '../lib/reconciliation';
import {today,nextDate} from '../lib/credit';
const brl=(v:number)=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(v/100);
export function GuerrilhaPanel({data,now}:{data:any,now:Date|null}){
 const audit=reconcilePortfolio(data,today()),month=today().slice(0,7);
 const payments=uniquePayments(data.payments||[]).filter((p:any)=>p.date?.slice(0,7)===month);
 const received=payments.reduce((sum:number,p:any)=>sum+Number(p.amount||0),0);
 const forecast=creditForecast(data.loans||[],data.agreements||[]),weekEnd=nextDate(today(),1,'Semanal');
 const agreementsDue=(data.agreements||[]).filter((a:any)=>!a.deleted&&a.status!=='Quitado'&&a.installments?.some((p:any)=>p.amount>p.paid&&p.due>=today()&&p.due<=weekEnd)).length;
 const metrics=[['Clientes cadastrados',audit.counts.clients],['Empréstimos ativos',audit.counts.loans],['Acordos ativos',audit.counts.agreements],['Acordos próximos em 7 dias',agreementsDue],['Parcelas vencidas',audit.counts.overdue],['Recebido neste mês',brl(received)],['Juros recebidos neste mês',brl(receivedInterest(data.payments||[],data.loans||[],data.agreements||[],month))]];
 return <section className="panel"><h2>Painel Guerrilha</h2><div className="panel-body"><p className="muted">Indicadores calculados a partir dos registros atuais. Atualizado em {now?now.toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}):'—'}.</p><div className="stats">{metrics.map(([label,value])=><div key={String(label)}><span>{label}</span><b>{value}</b></div>)}</div><p className="muted">Previsão atualmente em aberto: {brl(forecast.total)}. Este valor é saldo previsto, não recebimento realizado.</p></div></section>;
}
export function ReconciliationPanel({data}:{data:any}){
 const current=today().slice(0,7),[month,setMonth]=useState(current),[clientId,setClientId]=useState('Todos'),[kind,setKind]=useState('Todos');
 const audit=reconcilePortfolio(data,today()),clients=(data.clients||[]).filter((c:any)=>!c.deleted).sort((a:any,b:any)=>String(a.name).localeCompare(String(b.name),'pt-BR'));
 const contracts=[...(data.loans||[]).filter((x:any)=>!x.deleted).map((x:any)=>({...x,agreement:false})),...(data.agreements||[]).filter((x:any)=>!x.deleted).map((x:any)=>({...x,agreement:true}))];
 const allowed=new Set(contracts.filter((c:any)=>(clientId==='Todos'||c.clientId===clientId)&&(kind==='Todos'||(kind==='Acordos')===c.agreement)).map((c:any)=>c.id));
 const payments=uniquePayments(data.payments||[]).filter((p:any)=>(month==='Todos'||p.date?.slice(0,7)===month)&&(clientId==='Todos'||p.clientId===clientId)&&(kind==='Todos'||(kind==='Acordos')===!!p.agreement));
 const received=payments.reduce((sum:number,p:any)=>sum+Number(p.amount||0),0);
 const interest=receivedInterest(payments,data.loans||[],data.agreements||[]);
 const overdue=audit.overdue.filter((p:any)=>allowed.has(p.contractId));
 const months=Array.from({length:12},(_,i)=>{const d=new Date(current+'-01T12:00:00Z');d.setUTCMonth(d.getUTCMonth()-i);return d.toISOString().slice(0,7)});
 const dateLabel=(v:string)=>v.split('-').reverse().join('/');
 const exportCsv=()=>{const blob=new Blob([reconciliationCsv({...audit,overdue},clients)],{type:'text/csv;charset=utf-8'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='credit-control-auditoria-'+today()+'.csv';document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url)};
 return <div className="panel"><h2>Central de Conferência do Credit Control</h2><div className="panel-body"><p className="muted">Conferência somente leitura. Nenhum pagamento, parcela ou saldo é corrigido automaticamente.</p><button type="button" onClick={exportCsv}>Exportar auditoria CSV</button><div className="form-grid"><label>Período<select value={month} onChange={e=>setMonth(e.target.value)}><option value="Todos">Todos</option>{months.map(m=><option key={m} value={m}>{m}</option>)}</select></label><label>Cliente<select value={clientId} onChange={e=>setClientId(e.target.value)}><option value="Todos">Todos</option>{clients.map((c:any)=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>Operação<select value={kind} onChange={e=>setKind(e.target.value)}><option>Todos</option><option>Empréstimos</option><option>Acordos</option></select></label></div><div className="stats"><div><span>Recebimentos no período</span><b>{brl(received)}</b></div><div><span>Juros recebidos</span><b>{brl(interest)}</b></div><div><span>Parcelas vencidas</span><b>{overdue.length}</b></div><div><span>Saldo vencido</span><b>{brl(overdue.reduce((s:number,p:any)=>s+p.amount,0))}</b></div></div><h3>Integridade dos registros</h3>{audit.issues.length?audit.issues.map((issue:any,i:number)=><div className="reminder" key={i}><div><b>{issue.category} · {issue.count}</b><small>{issue.description}</small></div><span className="badge">{issue.status}</span></div>):<p>Nenhuma inconsistência estrutural identificada nas verificações executadas.</p>}{overdue.length>0&&<><h3>Parcelas vencidas</h3>{overdue.sort((a:any,b:any)=>a.due.localeCompare(b.due)).map((p:any)=><div className="reminder" key={p.contractId+'-'+p.due}><div><b>{clients.find((c:any)=>c.id===p.clientId)?.name||'Cliente não localizado'}</b><small>{p.agreement?'Acordo':'Empréstimo'} · vencimento {dateLabel(p.due)}</small></div><b>{brl(p.amount)}</b></div>)}</>}</div></div>;
}
