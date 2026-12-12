type ForecastMonth={month:string;loans:number;agreements:number;total:number};
// Combine only adjacent calendar months whose monthly amounts are identical.
export function forecastRanges(months:ForecastMonth[]){
 const ranges:(ForecastMonth&{end:string;count:number})[]=[];
 const index=(month:string)=>Number(month.slice(0,4))*12+Number(month.slice(5,7));
 for(const m of [...months].sort((a,b)=>a.month.localeCompare(b.month))){
  const last=ranges.at(-1);
  if(last&&index(m.month)===index(last.end)+1&&m.loans===last.loans&&m.agreements===last.agreements&&m.total===last.total){last.end=m.month;last.count++;}
  else ranges.push({...m,end:m.month,count:1});
 }
 return ranges;
}
// Show every unpaid installment, not only the first one for each contract.
export function nextDueRows(rows:any[]){
 return [...rows]
  .filter(p=>p.amount>p.paid)
  .sort((a,b)=>a.due.localeCompare(b.due)||a.number-b.number||String(a.l.id).localeCompare(String(b.l.id)))
  .map(p=>({...p,finalDue:p.l.mode==='Só Juros'?'':p.l.installments.map((i:any)=>i.due).sort().at(-1)}));
}
