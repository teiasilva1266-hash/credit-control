import {nextDate} from './credit';
// Keep the installment sequence, including gaps occupied by paid installments.
export function cascadeDates(rows:any[],id:string,date:string,period='Mensal',allowPartial=true){
 nextDate(date,0,period);
 const index=rows.findIndex(p=>p.id===id);
 if(index<0)throw Error('Parcela não encontrada.');
 const dates:Record<string,string>={};
 rows.forEach((p,i)=>{if(i>=index&&p.paid<p.amount&&(allowPartial||p.paid===0))dates[p.id]=nextDate(date,i-index,period)});
 return dates;
}
