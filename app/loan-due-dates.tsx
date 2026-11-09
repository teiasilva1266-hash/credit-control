'use client';
import {useState} from 'react';
import {cascadeDates} from '../lib/cascade-dates';
export default function LoanDueDates({loan}:{loan:any}){
 const [dates,setDates]=useState<Record<string,string>>({});
 const rows=[...loan.installments].sort((a,b)=>a.number-b.number);
 function change(id:string,date:string){setDates(old=>{try{return {...old,...cascadeDates(rows,id,date,loan.period||'Mensal',false)}}catch{return {...old,[id]:date}}})}
 return <><p>Ao alterar uma data, as próximas parcelas sem pagamentos acompanham automaticamente a periodicidade do empréstimo. Confira as datas e salve as alterações.</p>{rows.filter((p:any)=>p.paid===0).map((p:any)=><label key={p.id}>Vencimento da parcela {p.number}<input type="date" name={'due:'+p.id} required value={dates[p.id]??p.due} onChange={e=>change(p.id,e.target.value)}/></label>)}</>;
}
