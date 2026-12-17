const dateOk=(v:any)=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!isNaN(Date.parse(v+'T12:00:00Z'))&&new Date(v+'T12:00:00Z').toISOString().slice(0,10)===v;
function duplicates(rows:any[],key:string){
 const seen=new Set<string>(),dupes=new Set<string>();
 for(const row of rows){const value=row?.[key];if(value===undefined||value===null||value==='')continue;const k=String(value);if(seen.has(k))dupes.add(k);else seen.add(k);}
 return [...dupes];
}
// Read-only audit. Historical payments without a contract link are uncertain, not auto-corrected.
export function reconcilePortfolio(data:any,date:string){
 const clients=data.clients||[],loans=data.loans||[],agreements=data.agreements||[],payments=(data.payments||[]).filter((p:any)=>!p.deleted);
 const clientIds=new Set(clients.filter((c:any)=>!c.deleted).map((c:any)=>c.id));
 const contracts=[...loans,...agreements].filter((x:any)=>!x.deleted);
 const contractIds=new Set(contracts.map((x:any)=>x.id));
 const issues:any[]=[];
 const duplicateContractIds=duplicates(contracts,'id');
 if(duplicateContractIds.length)issues.push({status:'confirmado',category:'Contratos duplicados',count:duplicateContractIds.length,description:'IDs de contrato repetidos entre empréstimos e acordos.'});
 const installmentIds=contracts.flatMap((c:any)=>c.installments||[]);
 const duplicateInstallmentIds=duplicates(installmentIds,'id');
 if(duplicateInstallmentIds.length)issues.push({status:'confirmado',category:'Parcelas duplicadas',count:duplicateInstallmentIds.length,description:'IDs de parcela repetidos na carteira.'});
 const missingClients=contracts.filter((x:any)=>!clientIds.has(x.clientId));
 if(missingClients.length)issues.push({status:'confirmado',category:'Vínculo de cliente',count:missingClients.length,description:'Contratos sem cliente correspondente.'});
 const duplicatePaymentIds=duplicates(payments,'id');
 if(duplicatePaymentIds.length)issues.push({status:'confirmado',category:'Pagamentos duplicados',count:duplicatePaymentIds.length,description:'IDs de pagamento repetidos no histórico.'});
 const duplicateTokens=duplicates(payments,'token');
 if(duplicateTokens.length)issues.push({status:'confirmado',category:'Pagamentos duplicados',count:duplicateTokens.length,description:'Tokens de pagamento repetidos no histórico.'});
 const invalidPayments=payments.filter((p:any)=>!Number.isSafeInteger(p.amount)||p.amount<0||!dateOk(p.date));
 if(invalidPayments.length)issues.push({status:'confirmado',category:'Pagamento inválido',count:invalidPayments.length,description:'Valor ou data de recebimento inválidos.'});
 const invalidInstallments=contracts.flatMap((c:any)=>c.installments||[]).filter((p:any)=>!Number.isSafeInteger(p.amount)||!Number.isSafeInteger(p.paid)||p.amount<0||p.paid<0||p.paid>p.amount);
 if(invalidInstallments.length)issues.push({status:'confirmado',category:'Parcela inconsistente',count:invalidInstallments.length,description:'Parcelas com valor ou baixa fora dos limites.'});
 const invalidDueDates=contracts.flatMap((c:any)=>(c.installments||[]).filter((p:any)=>!dateOk(p.due)));
 if(invalidDueDates.length)issues.push({status:'confirmado',category:'Vencimento inválido',count:invalidDueDates.length,description:'Parcelas com data de vencimento ausente ou inválida.'});
 const paymentClientMismatch=payments.filter((p:any)=>{const contract=contracts.find((x:any)=>x.id===p.loanId);return contract&&p.clientId&&contract.clientId!==p.clientId;});
 if(paymentClientMismatch.length)issues.push({status:'confirmado',category:'Vínculo de recebimento',count:paymentClientMismatch.length,description:'Recebimentos associados a um cliente diferente do titular do contrato.'});
 const invalidPrincipals=contracts.filter((x:any)=>x.principal!==undefined&&(!Number.isSafeInteger(x.principal)||x.principal<0));
 if(invalidPrincipals.length)issues.push({status:'confirmado',category:'Capital inconsistente',count:invalidPrincipals.length,description:'Contratos com capital negativo ou valor não inteiro em centavos.'});
 const unlinked=payments.filter((p:any)=>!p.loanId||!contractIds.has(p.loanId));
 if(unlinked.length)issues.push({status:'incerto',category:'Histórico sem vínculo',count:unlinked.length,description:'Recebimentos sem contrato atual correspondente. Conferir origem; nenhum registro foi alterado.'});
 const overdue=contracts.flatMap((c:any)=> (c.installments||[]).filter((p:any)=>p.amount>p.paid&&dateOk(p.due)&&p.due<date).map((p:any)=>({contractId:c.id,clientId:c.clientId,due:p.due,amount:p.amount-p.paid,agreement:agreements.some((a:any)=>a.id===c.id)})));
 const archivedClients=new Set(clients.filter((c:any)=>!c.deleted&&c.recoveryArchivedAt).map((c:any)=>c.id));
 const operationalOverdue=overdue.filter((p:any)=>!archivedClients.has(p.clientId));
 return {issues,counts:{clients:clients.filter((c:any)=>!c.deleted&&!c.recoveryArchivedAt).length,loans:loans.filter((l:any)=>!l.deleted&&!archivedClients.has(l.clientId)&&l.status!=='Quitado'&&l.status!=='Renegociado').length,agreements:agreements.filter((a:any)=>!a.deleted&&!archivedClients.has(a.clientId)&&a.status!=='Quitado').length,payments:payments.length,overdue:operationalOverdue.length},overdue};
}

const csvCell=(value:any)=>{
 let text=String(value??'');
 if(/^\s*[=+@-]/.test(text))text="'"+text;
 return '"'+text.replace(/"/g,'""')+'"';
};
export function reconciliationCsv(audit:any,clients:any[]){
 const names=new Map((clients||[]).map((c:any)=>[c.id,c.name||'Cliente']));
 const rows=[
  ['Status','Categoria','Quantidade','Cliente','Contrato','Vencimento','Valor (R$)','Detalhe'],
  ...(audit.issues||[]).map((x:any)=>[x.status,x.category,x.count,'','','','',x.description]),
  ...(audit.overdue||[]).map((x:any)=>['pendente','Parcela vencida',1,names.get(x.clientId)||'Cliente não localizado',x.contractId,x.due,((x.amount||0)/100).toFixed(2).replace('.',','),x.agreement?'Acordo':'Empréstimo'])
 ];
 return '\uFEFF'+rows.map(row=>row.map(csvCell).join(';')).join('\r\n');
}
