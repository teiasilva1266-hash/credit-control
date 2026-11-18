'use client';
import {MessageCircle} from 'lucide-react';
import {nextDueRows} from '../lib/dashboard-summary';
import {dueSummary} from '../lib/due-summary';
const brl=(v:number)=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(v/100);
const dt=(v:string)=>v.split('-').reverse().join('/');
export function DueSummary({rows,date,weekEnd}:{rows:any[],date:string,weekEnd:string}){
 const summary=dueSummary(rows,date,weekEnd);
 const month=new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z'));
 return <section className="due-overview" aria-labelledby="due-heading">
  <div className="due-heading"><h2 id="due-heading">Acompanhe seus vencimentos</h2><button onClick={()=>{const list=document.getElementById('reminders');list?.scrollIntoView({behavior:'smooth',block:'start'});list?.focus({preventScroll:true})}}>Ver parcelas</button></div>
  <div className="due-metrics">
   <div className="due-metric due-late"><span>Total vencido</span><strong>{brl(summary.overdue.amount)}</strong><small>{summary.overdue.count} parcelas pendentes · até ontem</small></div>
   <div className="due-metric due-upcoming"><span>A vencer no mês</span><strong>{brl(summary.month.amount)}</strong><small>{summary.month.count} parcelas · de hoje ao fim de {month}</small></div>
   <div className="due-metric due-upcoming"><span>Hoje e próximos 7 dias</span><strong>{brl(summary.week.amount)}</strong><small>{summary.week.count} parcelas · {dt(date)} a {dt(weekEnd)}</small></div>
  </div>
  <p className="due-note">Valores pendentes de todas as parcelas. Os períodos a vencer podem se sobrepor.</p>
 </section>;
}
export function DueList({rows,date,onPay,onRemind,onOpenContract}:{rows:any[],date:string,onOpenContract:(l:any)=>void,onPay:(l:any,p:any)=>void,onRemind:(l:any,p:any)=>void}){
 const next=nextDueRows(rows);
 const groups=[{title:'Vencidos',className:'due-late',items:next.filter(p=>p.due<date),empty:'Nenhuma parcela vencida.'},{title:'Próximos a vencer',className:'due-upcoming',items:next.filter(p=>p.due>=date),empty:'Nenhum próximo vencimento.'}];
 return <section className="panel due-list" id="reminders" tabIndex={-1} aria-labelledby="due-list-heading"><h2 id="due-list-heading">Parcelas por vencimento</h2><div className="panel-body"><p className="muted">Todas as parcelas pendentes por empréstimo ou acordo. Vencidos primeiro, do mais antigo ao mais recente; depois, próximos vencimentos por data.</p>{groups.map(group=><section className={'due-group '+group.className} key={group.title} aria-label={group.title}><h3>{group.title} <span>{group.items.length} parcelas</span></h3>{group.items.map(p=><div className="reminder" key={p.l.id+'-'+p.id}><div><span className={'due-contract-tag '+(p.isAgreement||p.l.kind==='Acordo'?'agreement':'')}>{p.isAgreement||p.l.kind==='Acordo'?'ACORDO':'EMPRÉSTIMO'}</span><b>{p.c?.name||'Cliente'}</b><small>{p.due<date?'Venceu em ':p.due===date?'Vence hoje — ':'Vence em '}{dt(p.due)} · <strong>{brl(p.amount-p.paid)}</strong></small><small>{p.finalDue?'Último vencimento: '+dt(p.finalDue):'Só juros · término na quitação do capital'}</small></div><div className="due-row-actions"><button onClick={()=>onOpenContract(p.l)}>{p.isAgreement||p.l.kind==='Acordo'?'Abrir acordo':'Abrir empréstimo'}</button><button className={p.due===date?"due-today-button":undefined} title={p.due===date?"Abrir parcela que vence hoje":undefined} onClick={()=>onPay(p.l,p)}>{p.due===date?"Hoje":"Abrir parcela"}</button><button aria-label="Lembrete WhatsApp" onClick={()=>onRemind(p.l,p)}><MessageCircle size={16}/></button></div></div>)}{!group.items.length&&<p className="due-empty">{group.empty}</p>}</section>)}</div></section>;
}
