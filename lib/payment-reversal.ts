export function reversalProblem(data:any,p:any){
 if(!p||p.deleted)return 'Pagamento ausente ou já estornado.';
 if(!p.undo)return 'Este pagamento antigo não possui o registro necessário para estorno seguro.';
 const contract=(p.agreement?data.agreements:data.loans).find((l:any)=>l.id===p.loanId);
 if(!contract||contract.deleted)return 'O contrato não está disponível para estorno.';
 const linkedAgreements=!p.agreement?data.agreements.filter((g:any)=>g.loanId===contract.id&&!g.deleted):[];
 const renegotiatedOriginal=!p.agreement&&contract.status==='Renegociado'&&linkedAgreements.length===1;
 if(contract.status==='Renegociado'&&!renegotiatedOriginal)return 'O contrato foi renegociado sem um vínculo único e ativo; revise o histórico.';
 if(!p.agreement&&linkedAgreements.length>0&&!renegotiatedOriginal)return 'Existem acordos vinculados; revise o histórico antes de estornar.';
 const latest=data.payments.find((r:any)=>r.loanId===p.loanId&&!r.deleted);
 if(latest?.id!==p.id)return 'Estorne primeiro os pagamentos mais recentes deste contrato.';
 const current=renegotiatedOriginal
  ?{capitalSettled:contract.capitalSettled,installments:contract.installments}
  :{status:contract.status,capitalSettled:contract.capitalSettled,installments:contract.installments};
 const expected=renegotiatedOriginal
  ?{capitalSettled:p.undo.after.capitalSettled,installments:p.undo.after.installments}
  :p.undo.after;
 if(JSON.stringify(current)!==JSON.stringify(expected))return 'As parcelas foram alteradas depois deste pagamento; revise o contrato antes de estornar.';
 return '';
}
export function reversePayment(data:any,a:any){
 const p=data.payments.find((r:any)=>r.id===a.paymentId);
 if(p?.reversedAt)return false;
 const problem=reversalProblem(data,p);if(problem)throw Error(problem);
 const reason=String(a.reason||'').trim();if(a.confirmation!=='ESTORNAR'||reason.length<3||reason.length>1000)throw Error('Informe o motivo e digite ESTORNAR.');
 const l=(p.agreement?data.agreements:data.loans).find((l:any)=>l.id===p.loanId);
 const preserveRenegotiated=!p.agreement&&l.status==='Renegociado'&&data.agreements.filter((g:any)=>g.loanId===l.id&&!g.deleted).length===1;
 l.installments=structuredClone(p.undo.before.installments);
 if(!preserveRenegotiated)l.status=p.undo.before.status;
 if(Object.hasOwn(p.undo.before,'capitalSettled'))l.capitalSettled=p.undo.before.capitalSettled;else delete l.capitalSettled;
 p.deleted=true;p.reversedAt=new Date().toISOString();p.reversalReason=reason;
 return true;
}
