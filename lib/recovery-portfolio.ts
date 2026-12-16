// Arquivamento reversível: não apaga contratos, parcelas nem recebimentos.
export const isRecoveryClient=(c:any)=>Boolean(c?.recoveryArchivedAt);
export const isRecoveryContract=(l:any)=>Boolean(l?.recoveryArchivedAt);
export function operationalPortfolio(data:any){
 const archived=new Set((data.clients||[]).filter(isRecoveryClient).map((c:any)=>c.id));
 return {...data,loans:(data.loans||[]).filter((l:any)=>!archived.has(l.clientId)&&!isRecoveryContract(l)),agreements:(data.agreements||[]).filter((g:any)=>!archived.has(g.clientId)&&!isRecoveryContract(g))};
}
export function recoveryContracts(data:any,clientId:string){
 return [...(data.loans||[]),...(data.agreements||[])].filter((l:any)=>l.clientId===clientId&&!l.deleted&&(isRecoveryClient(data.clients.find((c:any)=>c.id===clientId))||isRecoveryContract(l)));
}
