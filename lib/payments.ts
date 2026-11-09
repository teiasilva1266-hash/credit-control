export function uniquePayments(payments:any[]){
 const ids=new Set(),tokens=new Set();
 return payments.filter(p=>{if(p.deleted||(p.id&&ids.has(p.id))||(p.token&&tokens.has(p.token)))return false;if(p.id)ids.add(p.id);if(p.token)tokens.add(p.token);return true;});
}
export function monthlyReceived(payments:any[],month:string){
 return uniquePayments(payments).filter(p=>p.date?.slice(0,7)===month).reduce((sum,p)=>sum+Number(p.amount||0),0);
}
