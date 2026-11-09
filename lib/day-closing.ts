import {uniquePayments} from './payments';
export const paymentMethods=['Pix','Dinheiro','Outros','Não informado'];
export function daySummary(data:any,date:string){
 const rows=uniquePayments(data.payments).filter((p:any)=>p.date===date);
 const base=rows.reduce((s:number,p:any)=>s+(p.baseAmount??p.amount),0),fees=rows.reduce((s:number,p:any)=>s+(p.lateFee||0),0);
 const methods=Object.fromEntries(paymentMethods.map(m=>[m,rows.filter((p:any)=>(p.paymentMethod||'Não informado')===m).reduce((s:number,p:any)=>s+p.amount,0)]));
 const fingerprint=JSON.stringify(rows.map((p:any)=>[p.id,p.amount,p.baseAmount??p.amount,p.lateFee||0,p.paymentMethod||'Não informado']).sort((a:any,b:any)=>a[0].localeCompare(b[0])));
 return {rows,base,fees,total:base+fees,methods,fingerprint};
}
export function closeDay(data:any,a:any,currentDate:string){
 if(typeof a.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(a.date)||!Number.isFinite(Date.parse(a.date+'T12:00:00Z'))||new Date(a.date+'T12:00:00Z').toISOString().slice(0,10)!==a.date||a.date>currentDate)throw Error('Data de fechamento inválida.');
 const counted=a.counted;if(!counted||Object.keys(counted).some(k=>!['Pix','Dinheiro','Outros'].includes(k))||['Pix','Dinheiro','Outros'].some(k=>!Number.isSafeInteger(counted[k])||counted[k]<0||counted[k]>1e11))throw Error('Informe os valores conferidos de Pix, dinheiro e outros.');
 const s=daySummary(data,a.date),actual=counted.Pix+counted.Dinheiro+counted.Outros;
 const record={id:crypto.randomUUID(),date:a.date,created:new Date().toISOString(),expected:s.total,base:s.base,fees:s.fees,methods:s.methods,counted:{...counted},actual,difference:actual-s.total,fingerprint:s.fingerprint,paymentIds:s.rows.map((p:any)=>p.id),notes:String(a.notes||'').trim().slice(0,1000)};
 data.dayClosings??=[];data.dayClosings.unshift(record);return record;
}
