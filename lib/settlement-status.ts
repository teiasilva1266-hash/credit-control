export function settlementInfo(loan:any,payments:any[]=[],isAgreement=false){
 const installments=Array.isArray(loan.installments)?loan.installments:[];
 if(!isAgreement&&loan.status==='Renegociado')return {status:'Conferir',remaining:0,note:'Dívida renegociada; o saldo é acompanhado no acordo vinculado, sem duplicar o valor aqui.'};
 if(!isAgreement&&loan.mode==='Só Juros'){
  const explicitSettlement=loan.capitalSettled===true||payments.some((p:any)=>p.loanId===loan.id&&!p.reversedAt&&!p.deleted&&p.type==='Quitação'&&Number(p.baseAmount??p.amount)>=Number(loan.principal||0));
  const remaining=explicitSettlement?0:Number(loan.principal||0)+installments.reduce((sum:number,p:any)=>sum+Math.max(0,Number(p.amount||0)-Number(p.paid||0)),0);
  return {status:explicitSettlement?'Quitado':remaining>0?'Em aberto':'Conferir',remaining,note:explicitSettlement?'Capital quitado com confirmação registrada.':'Juros recebidos não quitam o capital; principal permanece em aberto.'};
 }
 const remaining=installments.reduce((sum:number,p:any)=>sum+Math.max(0,Number(p.amount||0)-Number(p.paid||0)),0);
 const fullyPaid=installments.length>0&&installments.every((p:any)=>Number(p.paid||0)>=Number(p.amount||0));
 if(fullyPaid)return {status:'Quitado',remaining:0,note:'Quitação confirmada pelo histórico de parcelas.'};
 if(remaining>0)return {status:'Em aberto',remaining,note:'Existe saldo de parcelas a receber.'};
 return {status:'Conferir',remaining:0,note:'Saldo zerado sem comprovação suficiente de quitação.'};
}
