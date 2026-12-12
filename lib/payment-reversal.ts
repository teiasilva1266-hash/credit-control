export function reversalProblem(data:any,p:any){
 if(!p||p.deleted||p.reversedAt)return 'Pagamento ausente ou já estornado.';
 if(!p.undo)return 'Este pagamento antigo não possui o registro necessário para estorno seguro.';
 const contract=(p.agreement?data.agreements:data.loans).find((l:any)=>l.id===p.loanId&&!l.deleted);
 if(!contract)return 'Contrato não encontrado ou arquivado.';
 const linkedAgreement=!p.agreement&&data.agreements.find((g:any)=>g.loanId===contract.id&&!g.deleted);
 const renegotiated=contract.status==='Renegociado'&&!!linkedAgreement;
 if(contract.status==='Renegociado'&&!renegotiated)return 'Contrato renegociado sem acordo ativo vinculado; revise o histórico.';
 const latest=data.payments.find((r:any)=>r.loanId===p.loanId&&!r.deleted&&!r.reversedAt);
 if(latest?.id!==p.id)return 'Para manter os saldos corretos, estorne primeiro os pagamentos mais recentes deste contrato.';
 const current=renegotiated
  ? {installments:contract.installments}
  : {status:contract.status,capitalSettled:contract.capitalSettled,installments:contract.installments};
 const expected=renegotiated
  ? {installments:p.undo.after.installments}
  : p.undo.after;
 if(JSON.stringify(current)!==JSON.stringify(expected))return 'As parcelas foram alteradas depois deste pagamento; estorne os recebimentos posteriores ou revise o contrato.';
 return '';
}
export function reversePayment(data:any,a:any){
 const p=data.payments.find((r:any)=>r.id===a.paymentId);
 if(p?.reversedAt)return false;
 const problem=reversalProblem(data,p);if(problem)throw Error(problem);
 const reason=String(a.reason||'').trim();if(a.confirmation!=='ESTORNAR'||reason.length<3||reason.length>1000)throw Error('Informe o motivo e digite ESTORNAR.');
 const l=(p.agreement?data.agreements:data.loans).find((l:any)=>l.id===p.loanId&&!l.deleted);
 const linkedAgreement=!p.agreement&&data.agreements.find((g:any)=>g.loanId===l.id&&!g.deleted);
 l.installments=structuredClone(p.undo.before.installments);
 if(linkedAgreement){
  // O empréstimo original continua renegociado; só restaura a fotografia financeira anterior ao pagamento.
  l.status='Renegociado';
  l.previousStatus=p.undo.before.status;
  linkedAgreement.original=Math.max(0,Number(linkedAgreement.original||0)+Number(p.amount||0));
 }else{
  l.status=p.undo.before.status;
  if(Object.hasOwn(p.undo.before,'capitalSettled'))l.capitalSettled=p.undo.before.capitalSettled;else delete l.capitalSettled;
 }
 p.deleted=true;p.reversedAt=new Date().toISOString();p.reversalReason=reason;
 data.audit??=[];
 data.audit.push({id:crypto.randomUUID(),type:'reversePayment',paymentId:p.id,loanId:p.loanId,agreement:!!p.agreement,reason,date:new Date().toISOString()});
 return true;
}
