import {uniquePayments} from './payments';
export function dailyReceipts(payments:any[],month:string){
 const [year,m]=month.split('-').map(Number);
 const count=new Date(Date.UTC(year,m,0)).getUTCDate();
 const days=Array.from({length:count},(_,i)=>({date:month+'-'+String(i+1).padStart(2,'0'),day:i+1,total:0,count:0}));
 for(const p of uniquePayments(payments)){if(p.deleted)continue;const day=days.find(d=>d.date===p.date);if(day){day.total+=Number(p.amount||0);day.count++;}}
 return days;
}
