// Display-only totals; rows already contain the outstanding installments.
export function dueSummary(rows:any[],date:string,weekEnd:string){
 const pending=rows.filter(p=>p.amount>p.paid);
 const total=(items:any[])=>({count:items.length,amount:items.reduce((sum,p)=>sum+p.amount-p.paid,0)});
 return {
  overdue:total(pending.filter(p=>p.due<date)),
  month:total(pending.filter(p=>p.due>=date&&p.due.slice(0,7)===date.slice(0,7))),
  week:total(pending.filter(p=>p.due>=date&&p.due<=weekEnd)),
 };
}
