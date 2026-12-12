import {reversePayment} from './payment-reversal';
import {closeDay,paymentMethods} from './day-closing';
import {editAgreement} from './edit-agreement';
import {planClientImport} from './client-import';
import {importFinancial} from './financial-import';
export const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
export function nextDate(start:string,i:number,period='Mensal'){const b=new Date(start+'T12:00:00Z');if(isNaN(+b)||b.toISOString().slice(0,10)!==start)throw Error('Data inválida.');const d=new Date(b);if(period==='Mensal'){d.setUTCDate(1);d.setUTCMonth(b.getUTCMonth()+i);d.setUTCDate(Math.min(b.getUTCDate(),new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate()));}else d.setUTCDate(b.getUTCDate()+i*(period==='Semanal'?7:15));return d.toISOString().slice(0,10)}
export function schedule(principal:number,rate:number,n:number,start:string,period:string,system='Simples',mode='Parcelas'){
 if(!Number.isSafeInteger(principal)||principal<1||principal>1e11||!Number.isFinite(rate)||rate<0||rate>100||!Number.isInteger(n)||n<1||n>360||!['Mensal','Semanal','Quinzenal'].includes(period)||!['Simples','Price','SAC'].includes(system)||!['Parcelas','Só Juros'].includes(mode))throw Error('Verifique valor, juros, sistema e parcelas.');
 const r=rate/100;let balance=principal;const total=Math.round(principal*(1+r*n));const price=r?Math.round(principal*r/(1-Math.pow(1+r,-n))):Math.floor(principal/n);
 return Array.from({length:n},(_,i)=>{let interest=0,capital=0;if(mode==='Só Juros'){interest=Math.round(principal*r)}else if(system==='Simples'){capital=Math.floor(principal/n)+(i<principal%n?1:0);const allInterest=total-principal;interest=Math.floor(allInterest/n)+(i<allInterest%n?1:0);}else {interest=Math.round(balance*r);capital=system==='SAC'?Math.floor(principal/n)+(i<principal%n?1:0):i===n-1?balance:Math.min(balance,price-interest);if(capital<0)throw Error('Configuração inválida.');balance-=capital;}return {id:crypto.randomUUID(),number:i+1,due:nextDate(start,i,period),amount:capital+interest,capital,interest,paid:0};});
}
export const loanBalance=(l:any)=>l.status==='Renegociado'||(l.status==='Quitado'&&(l.mode!=='Só Juros'||l.capitalSettled===true))?0:l.mode==='Só Juros'?l.principal+l.installments.reduce((a:number,p:any)=>a+p.amount-p.paid,0):l.installments.reduce((a:number,p:any)=>a+p.amount-p.paid,0);
function amortizeFuture(l:any,future:any[],extra:number,current:any){
 if(!extra)return;
 if(future.some((p:any)=>p.paid>0))throw Error('Há pagamentos registrados em parcelas futuras. Faça a conferência antes de amortizar o excedente.');
 if(l.mode==='Só Juros'){
  if(extra>l.principal)throw Error('O valor recebido ultrapassa o saldo total do capital.');
  const principal=l.principal-extra;l.principal=principal;
  if(principal===0){for(const p of future){p.capital=0;p.interest=0;p.amount=0;}l.status='Quitado';l.capitalSettled=true;return;}
  if(future.length){const rows=schedule(principal,l.rate,future.length,future[0].due,l.period,l.system||'Simples','Só Juros');future.forEach((p:any,i:number)=>Object.assign(p,{capital:0,interest:rows[i].interest,amount:rows[i].amount}));}
  
  return;
 }
 const capital=future.reduce((sum:number,p:any)=>sum+Math.max(0,Number(p.capital??(p.amount-(p.interest||0)))),0);
 if(extra>capital)throw Error('O valor recebido ultrapassa o saldo total de capital das parcelas futuras.');
 const remaining=capital-extra;
 if(remaining===0){for(const p of future){p.capital=0;p.interest=0;p.amount=0;}return;}
 const rows=schedule(remaining,l.rate||0,future.length,future[0].due,l.period||'Mensal',l.system||'Simples','Parcelas');
 future.forEach((p:any,i:number)=>Object.assign(p,{capital:rows[i].capital,interest:rows[i].interest,amount:rows[i].amount}));
}
export function apply(data:any,a:any){data.agreements??=[];data.audit??=[];const id=()=>crypto.randomUUID(),text=(v:any,max=150)=>String(v||'').trim().slice(0,max);const amount=(v:any)=>{if(!Number.isSafeInteger(v)||v<1||v>1e11)throw Error('Valor inválido.');return v};const client=(cid:string)=>{const c=data.clients.find((x:any)=>x.id===cid&&!x.deleted);if(!c||c.status==='Bloqueado')throw Error('Selecione um cliente ativo.');return c};
 if(a.type==='importFinancial'){if(data.migrations?.some((m:any)=>m.batchId===a.payload?.batchId))return data;importFinancial(data,a.payload);
 }else if(a.type==='resetFinancial'){if(a.confirmation!=='ZERAR')throw Error('Digite ZERAR para confirmar.');data.loans=[];data.agreements=[];data.payments=[];
 }else if(a.type==='importClients'){const plan=planClientImport(data.clients,a.clients);if(!plan.added.length)return data;data.clients.unshift(...plan.added.map((c:any)=>({...c,id:id()})));
 }else if(a.type==='client'){const c=a.client;const name=text(c.name),document=text(c.document).replace(/\D/g,'');const original=c.id?data.clients.find((x:any)=>x.id===c.id):null;const preserveImported=original?.importedDocument&&String(c.document)===original.document;if(!name||(![11,14].includes(document.length)&&!preserveImported))throw Error('Informe nome e CPF/CNPJ com 11 ou 14 dígitos.');if(data.clients.some((x:any)=>!x.deleted&&x.document===document&&x.id!==c.id))throw Error('Documento já cadastrado.');const record:any={id:c.id||id(),name,document:preserveImported?original.document:document,phone:text(c.phone,30),email:text(c.email),status:c.status==='Bloqueado'?'Bloqueado':'Ativo',notes:text(c.notes,4000),referredBy:text(c.referredBy??original?.referredBy,150)};for(const k of ['cep','state','street','number','complement','district','city'])record[k]=text(c[k]);if(c.id){const idx=data.clients.findIndex((x:any)=>x.id===c.id);if(idx<0)throw Error('Cliente não encontrado.');data.clients[idx]={...data.clients[idx],...record};}else data.clients.unshift(record);
 }else if(a.type==='editLoan'){
 const existing=data.loans.find((l:any)=>l.id===a.loan.id&&!l.deleted);if(!existing)throw Error('Empréstimo não encontrado.');
 const locked=existing.installments.some((p:any)=>p.paid>0)||data.payments.some((p:any)=>p.loanId===existing.id)||data.agreements.some((g:any)=>g.loanId===existing.id)||['Quitado','Renegociado'].includes(existing.status);
 if(locked){
  if(Object.keys(a.loan).some(k=>!['id','notes','dueDates','referredBy'].includes(k)))throw Error('Valores e cliente não podem ser alterados após pagamentos ou acordos.');
  const updates=a.loan.dueDates||{};
  for(const [pid,due] of Object.entries(updates)){const p=existing.installments.find((p:any)=>p.id===pid);if(!p||p.paid>0||['Quitado','Renegociado'].includes(existing.status))throw Error('Esta parcela não pode ser alterada.');nextDate(String(due),0);if(existing.initial&&String(due)<existing.initial)throw Error('Vencimento deve ser posterior à data inicial.');}
  for(const p of existing.installments)if(updates[p.id])p.due=updates[p.id];
  existing.notes=text(a.loan.notes,4000);
  if(a.loan.referredBy!==undefined)existing.referredBy=text(a.loan.referredBy,150);
 }else{
  const temp={clients:data.clients,loans:[],agreements:[],payments:[],audit:[]};
  apply(temp,{type:'loan',loan:{...a.loan,referredBy:a.loan.referredBy??existing.referredBy}});
  Object.assign(existing,(temp.loans as any[])[0],{id:existing.id,created:existing.created});
 }
 }else if(a.type==='loan'){if(a.token!==undefined&&(typeof a.token!=='string'||a.token.length<16||a.token.length>100))throw Error('Identificação do cadastro inválida.');if(a.token&&data.loans.some((l:any)=>l.creationToken===a.token))return data;const l=a.loan;client(l.clientId);const system=l.system||'Simples',mode=l.mode||'Parcelas',paidCount=Number(l.paidCount||0);if(!Number.isInteger(paidCount)||paidCount<0||paidCount>l.n)throw Error('Número de parcelas já pagas inválido.');if(l.initial&&l.initial>l.start)throw Error('Vencimento deve ser posterior à data inicial.');const installments=schedule(l.principal,l.rate,l.n,l.start,l.period,system,mode);for(const p of installments.slice(0,paidCount))p.paid=p.amount;data.loans.unshift({id:id(),...(a.token?{creationToken:a.token}:{}),clientId:l.clientId,kind:l.kind||'Empréstimo',principal:l.principal,rate:l.rate,period:l.period,system,mode,initial:l.initial||today(),created:today(),notes:text(l.notes,4000),referredBy:text(l.referredBy,150),status:paidCount===l.n&&mode!=='Só Juros'?'Quitado':'Em andamento',installments});
 }else if(a.type==='editAgreement'){const index=data.agreements.findIndex((g:any)=>g.id===a.agreement?.id&&!g.deleted);if(index<0)throw Error('Acordo não encontrado.');data.agreements[index]=editAgreement(data.agreements[index],a.agreement,data.payments);
 }else if(a.type==='agreement'){const l=data.loans.find((x:any)=>x.id===a.loanId&&!x.deleted);if(!l||loanBalance(l)<=0||l.status==='Renegociado')throw Error('Selecione uma dívida em aberto.');const total=amount(a.amount);const installments=schedule(total,0,a.n,a.start,'Mensal');data.agreements.unshift({id:id(),loanId:l.id,clientId:l.clientId,principal:total,original:loanBalance(l),created:today(),notes:text(a.notes,4000),period:'Mensal',mode:'Parcelas',kind:'Acordo',status:'Em andamento',installments});l.previousStatus=l.status;l.status='Renegociado';
 }else if(a.type==='closeDay'){closeDay(data,a,today());
 }else if(a.type==='reversePayment'){if(!reversePayment(data,a))return data;
 }else if(a.type==='payment'){if(data.payments.some((p:any)=>p.token===a.token))return data;if(!a.token||a.token.length>100)throw Error('Identificação inválida.');const l=(a.agreement?data.agreements:data.loans).find((x:any)=>x.id===a.loanId&&!x.deleted);if(!l||['Quitado','Renegociado'].includes(l.status))throw Error('Dívida encerrada.');const val=amount(a.amount),lateFee=a.lateFee??0;if(!Number.isSafeInteger(lateFee)||lateFee<0||lateFee>1e11||!Number.isSafeInteger(val+lateFee)||val+lateFee>1e11)throw Error('Acréscimo por atraso inválido.');const paymentDate=a.date||today();nextDate(paymentDate,0);if(paymentDate>today())throw Error('Pagamento não pode ter data futura.');const paymentMethod=a.paymentMethod||'Não informado';if(!paymentMethods.includes(paymentMethod))throw Error('Forma de recebimento inválida.');const previous:any={status:l.status,installments:structuredClone(l.installments)};if(Object.hasOwn(l,'capitalSettled'))previous.capitalSettled=l.capitalSettled;let type='Parcela',interestAmount:number|undefined,principalAmortized:number|undefined;const touched:any[]=[];
 if(a.action==='settle'){if(val!==loanBalance(l))throw Error('Valor de quitação mudou. Atualize os dados.');for(const p of l.installments){touched.push({id:p.id,paid:p.paid});p.paid=p.amount;}l.status='Quitado';if(l.mode==='Só Juros')l.capitalSettled=true;type='Quitação';
 }else{const p=l.installments.find((x:any)=>x.id===a.installmentId);if(!p||p.amount<=p.paid)throw Error('Selecione uma parcela com saldo em aberto.');const installmentBalance=p.amount-p.paid,applied=Math.min(val,installmentBalance),extra=val-applied;const currentIndex=l.installments.indexOf(p);const future=l.installments.slice(currentIndex+1);if(extra){if(l.mode!=='Só Juros'&&!future.length)throw Error('Não há parcelas futuras para receber a amortização do excedente.');amortizeFuture(l,future,extra,p);}touched.push({id:p.id,paid:p.paid});interestAmount=(a.agreement||l.mode==='Só Juros')?applied:Math.min(applied,Math.max(0,(p.interest||0)-p.paid));p.paid+=applied;if(l.mode==='Só Juros'){type='Juros';if(l.principal===0){l.status='Quitado';l.capitalSettled=true;}else if(p.paid===p.amount&&!future.length){l.installments.push({...schedule(l.principal,l.rate,1,nextDate(p.due,1,l.period),l.period,l.system,'Só Juros')[0],number:p.number+1});}}else if(l.installments.every((x:any)=>x.paid===x.amount))l.status='Quitado';if(extra)principalAmortized=extra;}
 data.payments.unshift({id:id(),loanId:l.id,clientId:l.clientId,agreement:!!a.agreement,installmentId:a.installmentId||null,amount:val+lateFee,...(lateFee?{baseAmount:val,lateFee}:{}),...(interestAmount!==undefined?{interestAmount}:{}),...(principalAmortized?{principalAmortized}:{}),type,date:a.date||today(),notes:text(a.notes,1000),token:a.token,touched,paymentMethod,undo:{before:previous,after:{status:l.status,capitalSettled:l.capitalSettled,installments:structuredClone(l.installments)}}});
 }else if(a.type==='archive'){const list=a.entity==='client'?data.clients:a.entity==='agreement'?data.agreements:data.loans;const item=list.find((x:any)=>x.id===a.id);if(!item)throw Error('Registro não encontrado.');if(a.entity==='client'&&[...data.loans,...data.agreements].some((l:any)=>l.clientId===a.id&&!l.deleted&&loanBalance(l)>0))throw Error('Cliente possui dívidas em aberto. Bloqueie o cadastro se necessário.');if(a.entity==='agreement'){
 const l=data.loans.find((x:any)=>x.id===item.loanId&&!x.deleted);if(!l)throw Error('Empréstimo original não encontrado; o acordo foi preservado.');
 const receipts=data.payments.filter((p:any)=>p.agreement&&p.loanId===a.id&&!p.deleted&&!p.reversedAt).sort((x:any,y:any)=>String(x.date||'').localeCompare(String(y.date||''))||String(x.id).localeCompare(String(y.id)));
 if(receipts.length&&l.mode==='Só Juros')throw Error('A exclusão deste acordo exige conferência especializada porque o empréstimo original é do tipo Só Juros. O acordo foi preservado.');
 const creditTotal=receipts.reduce((sum:number,p:any)=>sum+Math.max(0,Number(p.baseAmount??(p.amount-(p.lateFee||0)))),0);
 const originalBalance=l.installments.reduce((sum:number,p:any)=>sum+Math.max(0,p.amount-p.paid),0);
 if(!Number.isSafeInteger(creditTotal)||creditTotal>originalBalance)throw Error('Os pagamentos do acordo ultrapassam o saldo atual do empréstimo original. O acordo foi preservado para conferência.');
 let status=l.previousStatus||'Em andamento';
 for(const payment of receipts){
  const baseAmount=Number(payment.baseAmount??(payment.amount-(payment.lateFee||0)));
  let remaining=baseAmount,interestAmount=0;const touched:any[]=[];
  const before:any={status,installments:structuredClone(l.installments)};if(Object.hasOwn(l,'capitalSettled'))before.capitalSettled=l.capitalSettled;
  for(const installment of l.installments){
   if(remaining<=0)break;const due=Math.max(0,installment.amount-installment.paid);if(!due)continue;
   const applied=Math.min(remaining,due);touched.push({id:installment.id,paid:installment.paid});
   interestAmount+=Math.min(applied,Math.max(0,(installment.interest||0)-installment.paid));installment.paid+=applied;remaining-=applied;
  }
  if(remaining>0)throw Error('Não foi possível conciliar integralmente os pagamentos do acordo com o empréstimo original.');
  if(l.installments.every((p:any)=>p.paid===p.amount))status='Quitado';
  l.status=status;
  payment.sourceAgreementId=a.id;payment.agreement=false;payment.loanId=l.id;payment.installmentId=touched.length===1?touched[0].id:null;payment.touched=touched;payment.interestAmount=interestAmount;payment.type=l.mode==='Só Juros'?'Juros':'Parcela';payment.undo={before,after:{status:l.status,capitalSettled:l.capitalSettled,installments:structuredClone(l.installments)}};
  payment.transferredFromAgreementAt=new Date().toISOString();
 }
 l.status=status;delete l.previousStatus;
 }
 item.deleted=true;
 }else throw Error('Operação inválida.');data.audit.push({id:id(),type:a.type,date:new Date().toISOString()});return data;
}
