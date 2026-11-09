// Presentation only: never reorder stored installments or change balances.
export function earliestPending(contract:any){
 return [...contract.installments].filter((p:any)=>p.amount>p.paid).sort((a:any,b:any)=>a.due.localeCompare(b.due)||a.number-b.number)[0];
}
export function sortAgreements(agreements:any[],name:(l:any)=>string){
 return [...agreements].sort((a,b)=>name(a).trim().localeCompare(name(b).trim(),'pt-BR',{sensitivity:'base',numeric:true})||a.id.localeCompare(b.id));
}
