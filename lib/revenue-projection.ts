import {monthlyReceived} from './payments';
import {nextDate} from './credit';
type Entry={contractId:string;clientId:string;due:string;amount:number;agreement:boolean;estimated:boolean};
export function revenueProjection(loans:any[],agreements:any[],date:string,count=12){
 const start=date.slice(0,7)+'-01';
 const months=Array.from({length:count},(_,i)=>({month:nextDate(start,i).slice(0,7),loans:0,agreements:0,total:0,estimated:0,entries:[] as Entry[]}));
 const end=nextDate(start,count);
 const overdue={loans:0,agreements:0,total:0};
 const add=(entry:Entry)=>{
  if(entry.amount<=0)return;
  const key=entry.agreement?'agreements':'loans';
  if(entry.due<date){if(!entry.estimated){overdue[key]+=entry.amount;overdue.total+=entry.amount;}return;}
  const month=months.find(m=>m.month===entry.due.slice(0,7));if(!month)return;
  month[key]+=entry.amount;month.total+=entry.amount;month.estimated+=entry.estimated?entry.amount:0;month.entries.push(entry);
 };
 for(const [records,agreement] of [[loans,false],[agreements,true]] as [any[],boolean][]){
  for(const l of records){
   if(l.deleted||l.status==='Quitado'||l.status==='Renegociado')continue;
   const installments=[...(l.installments||[])].sort((a,b)=>a.due.localeCompare(b.due)||a.number-b.number);
   for(const p of installments)add({contractId:l.id,clientId:l.clientId,due:p.due,amount:Math.max(0,(agreement?p.amount:p.interest||0)-p.paid),agreement,estimated:false});
   // This extends the forecast only. It never creates installments or charges.
   if(!agreement&&l.mode==='Só Juros'&&l.principal>0&&installments.length){
    const interest=Math.round(l.principal*l.rate/100);
    if(!Number.isSafeInteger(interest)||interest<=0)continue;
    let due=installments.at(-1).due;
    while(due<end){
     due=nextDate(due,1,l.period);
     if(due>=end)break;
     add({contractId:l.id,clientId:l.clientId,due,amount:interest,agreement:false,estimated:true});
    }
   }
  }
 }
 for(const m of months)m.entries.sort((a,b)=>a.due.localeCompare(b.due)||a.clientId.localeCompare(b.clientId));
 return {months,overdue,total:months.reduce((sum,m)=>sum+m.total,0),estimated:months.reduce((sum,m)=>sum+m.estimated,0)};
}

// Cash totals use the same receipt basis as the chart and reports. Scheduled
// principal is separate from interest; interest-only principal has no due date.
export function monthlyCashProjection(loans:any[],agreements:any[],payments:any[],date:string,count=12){
 const forecast=revenueProjection(loans,agreements,date,count);
 let overdueCapital=0;
 const capitalEntries=loans.filter(l=>!l.deleted&&l.status!=='Quitado'&&l.status!=='Renegociado'&&l.mode!=='Só Juros').flatMap(l=>(l.installments||[]).map((p:any)=>({contractId:l.id,clientId:l.clientId,due:p.due,amount:Math.max(0,p.amount-p.paid)-Math.max(0,(p.interest||0)-p.paid)})));
 for(const e of capitalEntries)if(e.due<date)overdueCapital+=e.amount;
 const months=forecast.months.map(m=>{
  const capital=capitalEntries.filter(e=>e.due>=date&&e.due.slice(0,7)===m.month);
  const scheduledCapital=capital.reduce((s,e)=>s+e.amount,0);
  const received=monthlyReceived(payments,m.month),remaining=m.total+scheduledCapital;
  return {...m,capitalEntries:capital.filter(e=>e.amount>0),scheduledCapital,received,remaining,combined:received+remaining};
 });
 return {...forecast,months,overdueCapital,unscheduledCapital:loans.filter(l=>!l.deleted&&l.status!=='Quitado'&&l.status!=='Renegociado'&&l.mode==='Só Juros').reduce((s,l)=>s+l.principal,0)};
}
