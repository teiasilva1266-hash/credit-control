export function reversalProblem(data:any,p:any){
 if(!p||p.deleted)return 'Pagamento ausente ou já estornado.';
 if(!p.undo)return 'Este pagamento antigo não possui o registro necessário para estorno seguro.';
 const contract=(p.agreement?data.agreements:data.loans).find((l:any)=>l.id===p.loanId);
 if(!contract||contract.deleted||contract.status==='Renegociado'||(!p.agreement&&data.agreements.some((g:any)=>g.loanId===contract.id&&!g.deleted)))return 'O contrato foi arquivado ou renegociado; o estorno exige revisão.';
 const latest=data.payments.find((r:any)=>r.loanId===p.loanId&&!r.deleted);
 if(latest?.id!==p.id)return 'Estorne primeiro os pagamentos mais recentes deste contrato.';
 if(JSON.stringify({status:contract.status,capitalSettled:contract.capitalSettled,installments:contract.installments})!==JSON.stringify(p.undo.after))return 'As parcelas foram alteradas depois deste pagamento; revise o contrato antes de estornar.';
 return '';
}
export function reversePayment(data:any,a:any){
 const p=data.payments.find((r:any)=>r.id===a.paymentId);
 if(p?.reversedAt)return false;
 const problem=reversalProblem(data,p);if(problem)throw Error(problem);
 const reason=String(a.reason||'').trim();if(a.confirmation!=='ESTORNAR'||reason.length<3||reason.length>1000)throw Error('Informe o motivo e digite ESTORNAR.');
 const l=(p.agreement?data.agreements:data.loans).find((l:any)=>l.id===p.loanId);
 l.installments=structuredClone(p.undo.before.installments);l.status=p.undo.before.status;if(Object.hasOwn(p.undo.before,'capitalSettled'))l.capitalSettled=p.undo.before.capitalSettled;else delete l.capitalSettled;
 p.deleted=true;p.reversedAt=new Date().toISOString();p.reversalReason=reason;
 return true;
}
