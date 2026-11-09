import {loanBalance} from './credit';
import {receivedInterest} from './received-interest';

export type ReportFilters = {clientId:string; query:string; from:string; to:string; includeDeleted:boolean};
export const emptyReportFilters:ReportFilters={clientId:'',query:'',from:'',to:'',includeDeleted:false};
export const money=(v:number)=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(v/100);
export const displayDate=(v:string)=>v?v.split('-').reverse().join('/'):'—';
const normalize=(v:any)=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const sum=(rows:any[],key:string)=>rows.reduce((s,r)=>s+Number(r[key]||0),0);
export {uniquePayments} from './payments';
import {uniquePayments} from './payments';
export function buildReports(data:any,filters:ReportFilters,asOf:string){
 const loans:any[]=data.loans||[],agreements:any[]=data.agreements||[],clients:any[]=data.clients||[];
 const contracts=[...loans,...agreements],clientMap=new Map(clients.map(c=>[c.id,c]));
 const contractMap=new Map(contracts.map(l=>[l.id,l]));
 const query=normalize(filters.query);
 const matches=(id:string)=>{const c=clientMap.get(id);return (!filters.clientId||id===filters.clientId)&&(!query||normalize([c?.name,c?.document,c?.phone,c?.email].join(' ')).includes(query));};
 const inRange=(d:string)=>!!d&&(!filters.from||d>=filters.from)&&(!filters.to||d<=filters.to);
 const balance=(l:any)=>l.deleted?0:loanBalance(l);
 const daysLate=(due:string)=>Math.max(0,Math.floor((Date.parse(asOf+'T12:00:00Z')-Date.parse(due+'T12:00:00Z'))/86400000));
 const fullPayments=uniquePayments(data.payments||[]).map(p=>({...p,clientId:p.clientId||contractMap.get(p.loanId)?.clientId}));
 const selectedPayments=fullPayments.filter(p=>matches(p.clientId));
 const rangePayments=selectedPayments.filter(p=>inRange(p.date));
 const scoped=contracts.filter(l=>matches(l.clientId));
 const open=scoped.filter(l=>balance(l)>0);
 const installments=open.flatMap(l=>l.installments.filter((p:any)=>p.amount>p.paid).map((p:any)=>({id:p.id,loanId:l.id,clientId:l.clientId,client:clientMap.get(l.clientId)?.name||'Cliente não encontrado',phone:clientMap.get(l.clientId)?.phone||'',origin:agreements.some(a=>a.id===l.id)?'Acordo':'Empréstimo',number:p.number,due:p.due,amount:p.amount,paid:p.paid,balance:p.amount-p.paid,daysLate:daysLate(p.due),status:p.due<asOf?'Atrasado':p.due===asOf?'Vence hoje':'A vencer',interest:agreements.some(a=>a.id===l.id)?p.amount-p.paid:Math.max(0,(p.interest||0)-p.paid)}))).sort((a,b)=>a.due.localeCompare(b.due)||a.client.localeCompare(b.client,'pt-BR'));
 const dueRange=installments.filter(p=>inRange(p.due));
 const overdue=dueRange.filter(p=>p.daysLate>0);
 const currentOverdue=installments.filter(p=>p.daysLate>0);
 const loanRows=(records:any[],isAgreement:boolean)=>records.filter(l=>matches(l.clientId)&&(filters.includeDeleted||!l.deleted)&&inRange(isAgreement?l.created:l.initial||l.created)).map(l=>{
  const ps=fullPayments.filter(p=>p.loanId===l.id);
  const remaining=l.installments.filter((p:any)=>p.amount>p.paid).sort((a:any,b:any)=>a.due.localeCompare(b.due));
  return {id:l.id,client:clientMap.get(l.clientId)?.name||'Cliente não encontrado',document:clientMap.get(l.clientId)?.document||'',date:isAgreement?l.created:l.initial||l.created,principal:l.principal,rate:l.rate||0,system:l.system||'Simples',mode:l.mode||'Parcelas',period:l.period||'Mensal',count:l.installments.length,paidCount:l.installments.filter((p:any)=>p.paid===p.amount).length,received:sum(ps,'amount'),balance:balance(l),next:balance(l)>0?remaining[0]?.due||'':'',status:l.deleted?'Excluído':l.status==='Renegociado'?'Renegociado':balance(l)===0?'Quitado':remaining.some((p:any)=>p.due<asOf)?'Atrasado':'Em andamento',notes:l.notes||'',original:l.original||0};
 }).sort((a,b)=>b.date.localeCompare(a.date)||a.client.localeCompare(b.client,'pt-BR'));
 const clientRows=clients.filter(c=>matches(c.id)&&(filters.includeDeleted||!c.deleted)).map(c=>({id:c.id,client:c.name,document:c.document||'',phone:c.phone||'',email:c.email||'',status:c.deleted?'Excluído':c.status||'Ativo',city:[c.city,c.state].filter(Boolean).join(' / '),address:[c.street,c.number,c.complement,c.district,c.cep].filter(Boolean).join(', '),loans:loans.filter(l=>l.clientId===c.id&&!l.deleted).length,agreements:agreements.filter(l=>l.clientId===c.id&&!l.deleted).length,balance:scoped.filter(l=>l.clientId===c.id).reduce((s,l)=>s+balance(l),0),overdue:sum(currentOverdue.filter(p=>p.clientId===c.id),'balance'),received:sum(rangePayments.filter(p=>p.clientId===c.id),'amount'),notes:c.notes||''})).sort((a,b)=>a.client.localeCompare(b.client,'pt-BR'));
 const paymentRows=rangePayments.map(p=>({id:p.id,loanId:p.loanId,date:p.date,client:clientMap.get(p.clientId)?.name||'Cliente não encontrado',origin:p.agreement||agreements.some(a=>a.id===p.loanId)?'Acordo':'Empréstimo',number:contractMap.get(p.loanId)?.installments.find((i:any)=>i.id===p.installmentId)?.number||'—',status:p.type||'Parcela',paymentMethod:p.paymentMethod||'Não informado',amount:p.amount,baseAmount:p.baseAmount??p.amount,lateFee:p.lateFee||0,interest:receivedInterest([p],loans,agreements),notes:p.notes||''})).sort((a,b)=>b.date.localeCompare(a.date));
 const months=new Map<string,any>();
 const month=(date:string)=>{const key=date.slice(0,7);if(!months.has(key))months.set(key,{id:key,month:key,received:0,interest:0,lateFees:0,settlements:0,due:0,forecast:0});return months.get(key);};
 for(const p of paymentRows){const m=month(p.date);m.received+=p.amount;m.interest+=p.interest;m.lateFees+=p.lateFee;if(p.status==='Quitação')m.settlements+=p.baseAmount;}
 for(const p of dueRange){const m=month(p.due);m.due+=p.balance;m.forecast+=p.interest;}
 const aging=[{label:'1 a 7 dias',min:1,max:7},{label:'8 a 30 dias',min:8,max:30},{label:'31 a 60 dias',min:31,max:60},{label:'61 a 90 dias',min:61,max:90},{label:'Mais de 90 dias',min:91,max:Infinity}].map(b=>{const rows=overdue.filter(p=>p.daysLate>=b.min&&p.daysLate<=b.max);return {id:b.label,label:b.label,count:rows.length,clients:new Set(rows.map(p=>p.clientId)).size,amount:sum(rows,'balance')};});
 const capital=open.reduce((s,l)=>s+(agreements.some(a=>a.id===l.id)?balance(l):l.mode==='Só Juros'?l.principal:l.installments.reduce((v:number,p:any)=>v+Math.max(0,(p.capital??p.amount)-Math.max(0,p.paid-(p.interest||0))),0)),0);
 const outstanding=open.reduce((s,l)=>s+balance(l),0);
 return {clients:clientRows,loans:loanRows(loans,false),agreements:loanRows(agreements,true),payments:paymentRows,receivables:dueRange,overdue,monthly:[...months.values()].sort((a,b)=>a.month.localeCompare(b.month)),aging,summary:{clients:clients.filter(c=>matches(c.id)&&!c.deleted).length,activeLoans:open.filter(l=>loans.some(x=>x.id===l.id)).length,activeAgreements:open.filter(l=>agreements.some(x=>x.id===l.id)).length,received:sum(paymentRows,'amount'),interest:sum(paymentRows,'interest'),lateFees:sum(paymentRows,'lateFee'),outstanding,capital,overdue:sum(currentOverdue,'balance'),overduePercent:outstanding?sum(currentOverdue,'balance')/outstanding*100:0,unscheduledCapital:sum(open.filter(l=>l.mode==='Só Juros'),'principal'),dueInRange:sum(dueRange,'balance'),overdueInRange:sum(overdue,'balance')},asOf};
}
export function csvCell(value:unknown){let s=String(value??'');if(/^[\s]*[=+@-]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';}
export function toCsv(rows:unknown[][]){return '\uFEFF'+rows.map(row=>row.map(csvCell).join(';')).join('\r\n');}
