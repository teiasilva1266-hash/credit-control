import {loanBalance} from './credit';
import {uniquePayments} from './payments';

export type AuditStatus='confirmado'|'pendente'|'incerto';
export type AuditFinding={id:string;status:AuditStatus;code:string;client:string;contract:string;message:string;expected?:number;actual?:number;recordIds:string[]};

/**
 * Read-only financial consistency audit. It never mutates the supplied snapshot.
 * Findings are evidence-based: missing legacy links are marked uncertain, not silently treated as errors.
 */
export function auditFinancialData(data:any):{findings:AuditFinding[];summary:{confirmed:number;pending:number;uncertain:number;checkedClients:number;checkedContracts:number;checkedPayments:number}}{
 const clients=data?.clients||[],loans=data?.loans||[],agreements=data?.agreements||[],payments=data?.payments||[];
 const clientMap=new Map(clients.map((c:any)=>[c.id,c]));
 const contracts=[...loans.map((x:any)=>({...x,__kind:'Empréstimo'})),...agreements.map((x:any)=>({...x,__kind:'Acordo'}))];
 const contractMap=new Map(contracts.map((c:any)=>[c.id,c]));
 const findings:AuditFinding[]=[];
 const add=(status:AuditStatus,code:string,c:any,contract:any,message:string,recordIds:string[]=[],expected?:number,actual?:number)=>findings.push({id:[code,contract?.id||c?.id||'carteira'].join(':'),status,code,client:c?.name||'Cliente não identificado',contract:contract?contract.__kind+' '+String(contract.id).slice(0,12):'Carteira',message,recordIds,...(expected===undefined?{}:{expected}),...(actual===undefined?{}:{actual})});
 for(const l of loans.filter((x:any)=>!x.deleted)){
  const c=clientMap.get(l.clientId);
  if(!c||c.deleted)add('confirmado','cliente-ausente',c,l,'Contrato ativo aponta para cliente inexistente ou arquivado.',[l.id]);
  if(!Array.isArray(l.installments)||!l.installments.length){add('confirmado','parcelas-ausentes',c,l,'Contrato não possui parcelas válidas.',[l.id]);continue;}
  for(const p of l.installments){
   if(!Number.isSafeInteger(p.amount)||!Number.isSafeInteger(p.paid)||p.amount<0||p.paid<0||p.paid>p.amount)add('confirmado','parcela-invalida',c,l,'Valor da parcela ou valor pago é inválido.',[l.id,p.id]);
   if(Number.isSafeInteger(p.capital)&&Number.isSafeInteger(p.interest)&&p.amount!==p.capital+p.interest)add('confirmado','composicao-parcela',c,l,'Valor da parcela não corresponde à soma de capital e juros.',[l.id,p.id],p.capital+p.interest,p.amount);
  }
  if(l.status==='Quitado'&&loanBalance(l)>0)add(l.mode==='Só Juros'&&!l.capitalSettled?'pendente':'confirmado','quitado-com-saldo',c,l,'Contrato aparece como quitado, mas ainda existe saldo calculado.',[l.id],0,loanBalance(l));
  if(l.mode==='Só Juros'&&l.status==='Quitado'&&!l.capitalSettled)add('pendente','capital-sem-comprovacao',c,l,'Capital de empréstimo Só Juros não tem comprovação explícita de quitação.',[l.id],0,l.principal);
  if(l.status==='Renegociado'&&!agreements.some((g:any)=>g.loanId===l.id&&!g.deleted))add('confirmado','renegociacao-sem-acordo',c,l,'Empréstimo renegociado não possui acordo correspondente.',[l.id]);
 }
 for(const g of agreements.filter((x:any)=>!x.deleted)){
  const c=clientMap.get(g.clientId),parent=loans.find((l:any)=>l.id===g.loanId);
  if(!c||c.deleted)add('confirmado','cliente-acordo-ausente',c,g,'Acordo aponta para cliente inexistente ou arquivado.',[g.id]);
  if(!parent)add('incerto','origem-acordo-ausente',c,g,'Não foi localizado o empréstimo original; confirme a origem da renegociação.',[g.id]);
  else if(parent.clientId!==g.clientId)add('confirmado','cliente-divergente-acordo',c,g,'O cliente do acordo é diferente do cliente do empréstimo original.',[g.id,parent.id]);
  else if(parent.status!=='Renegociado')add('pendente','status-origem-acordo',c,g,'Existe acordo, mas o empréstimo original não está marcado como renegociado.',[g.id,parent.id]);
 }
 const activePayments=uniquePayments(payments.filter((p:any)=>!p.deleted));
 for(const p of activePayments){
  const contract=contractMap.get(p.loanId),c=clientMap.get(p.clientId||contract?.clientId);
  if(!contract){add(p.importedHistorical?'incerto':'confirmado','pagamento-sem-contrato',c,null,p.importedHistorical?'Pagamento histórico importado sem vínculo recuperável.':'Pagamento aponta para contrato inexistente.',[p.id]);continue;}
  if(p.clientId&&p.clientId!==contract.clientId)add('confirmado','cliente-divergente-pagamento',c,contract,'O cliente registrado no pagamento diverge do cliente do contrato.',[p.id,contract.id]);
  if(p.agreement&&!agreements.some((g:any)=>g.id===p.loanId))add('confirmado','origem-pagamento-divergente',c,contract,'Pagamento marcado como acordo, mas vinculado a empréstimo.',[p.id,contract.id]);
  if(!p.installmentId&& !p.importedHistorical)add('pendente','pagamento-sem-parcela',c,contract,'Pagamento não identifica a parcela correspondente; conciliação automática não é possível.',[p.id,contract.id]);
  if(p.installmentId&&!contract.installments?.some((i:any)=>i.id===p.installmentId))add('confirmado','parcela-pagamento-ausente',c,contract,'Pagamento aponta para parcela que não existe no contrato.',[p.id,contract.id,p.installmentId]);
 }
 const summary={confirmed:findings.filter(x=>x.status==='confirmado').length,pending:findings.filter(x=>x.status==='pendente').length,uncertain:findings.filter(x=>x.status==='incerto').length,checkedClients:clients.filter((c:any)=>!c.deleted).length,checkedContracts:contracts.filter((c:any)=>!c.deleted).length,checkedPayments:activePayments.length};
 return {findings,summary};
}
