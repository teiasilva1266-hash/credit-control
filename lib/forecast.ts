// No cartão: uma parcela mensal por acordo ativo. A tabela mantém a distribuição por vencimento.
export function creditForecast(loans:any[],agreements:any[]){
 const entries:any[]=[];
 for(const [records,isAgreement] of [[loans,false],[agreements,true]] as [any[],boolean][]){
  for(const l of records){if(l.deleted||l.status==='Quitado'||l.status==='Renegociado')continue;
   for(const p of l.installments){const remaining=Math.max(0,isAgreement?p.amount-p.paid:(p.interest||0)-p.paid);if(remaining>0)entries.push({date:p.due,amount:remaining,agreement:isAgreement,loanId:l.id});}
  }
 }
 const months:any[]=[];for(const e of entries){const month=e.date.slice(0,7);let m=months.find(x=>x.month===month);if(!m){m={month,loans:0,agreements:0,total:0};months.push(m)}m[e.agreement?'agreements':'loans']+=e.amount;m.total+=e.amount;}
 const monthlyAgreements=agreements.filter(l=>!l.deleted&&l.status!=='Quitado'&&l.status!=='Renegociado').reduce((sum,l)=>sum+(l.installments.find((p:any)=>p.amount>p.paid)?.amount||0),0);
 const loanInterest=entries.filter(e=>!e.agreement).reduce((sum,e)=>sum+e.amount,0);
 return {total:loanInterest+monthlyAgreements,months:months.sort((a,b)=>a.month.localeCompare(b.month))};
}
