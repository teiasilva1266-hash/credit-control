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
export const loanBalance=(l:any)=>l.status==='Renegociado'||l.status==='Quitado'?0:l.mode==='Só Juros'?l.principal+l.installments.reduce((a:number,p:any)=>a+p.amount-p.paid,0):l.installments.reduce((a:number,p:any)=>a+p.amount-p.paid,0);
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
export function apply(data:any,a:any){data.agreements??=[];data.audit??=[];const id=()=>crypto.randomUUID(),text=(v:any,max=150)=>String(v||'').trim().slice(0,max);const amount=(v:any)=>{if(!Number.isSafeInteger(v)||v<1||v>1e11)throw Error('Valor inválido.');return v};const client=(cid:string)=>{const c=data.clients.find((x:any)=>x.id===cid&&!x.deleted);if(!c||c.status==='Bloqueado'||c.recoveryArchivedAt)throw Error('Selecione um cliente ativo.');return c};
 if(a.type==='importFinancial'){if(data.migrations?.some((m:any)=>m.batchId===a.payload?.batchId))return data;importFinancial(data,a.payload);
 }else if(a.type==='resetFinancial'){if(a.confirmation!=='ZERAR')throw Error('Digite ZERAR para confirmar.');data.loans=[];data.agreements=[];data.payments=[];
 }else if(a.type==='importClients'){const plan=planClientImport(data.clients,a.clients);if(!plan.added.length)return data;data.clients.unshift(...plan.added.map((c:any)=>({...c,id:id()})));
 }else if(a.type==='client'){const c=a.client;const name=text(c.name),document=text(c.document).replace(/\D/g,'');const original=c.id?data.clients.find((x:any)=>x.id===c.id):null;const preserveImported=original?.importedDocument&&String(c.document)===original.document;if(!name||(![11,14].includes(document.length)&&!preserveImported))throw Error('Informe nome e CPF/CNPJ com 11 ou 14 dígitos.');if(data.clients.some((x:any)=>!x.deleted&&x.document===document&&x.id!==c.id))throw Error('Documento já cadastrado.');const record:any={id:c.id||id(),name,document:preserveImported?original.document:document,phone:text(c.phone,30),email:text(c.email),status:c.status==='Bloqueado'?'Bloqueado':'Ativo',notes:text(c.notes,4000),referredBy:text(c.referredBy??original?.referredBy,150)};for(const k of ['cep','state','street','number','complement','district','city'])record[k]=text(c[k]);if(c.id){const idx=data.clients.findIndex((x:any)=>x.id===c.id);if(idx<0)throw Error('Cliente não encontrado.');data.clients[idx]={...data.clients[idx],...record,...(data.clients[idx].recoveryArchivedAt?{status:'Bloqueado'}:{})};}else data.clients.unshift(record);
 }else if(a.type==='editLoan'){
 const existing=data.loans.find((l:any)=>l.id===a.loan.id&&!l.deleted);if(!existing)throw Error('Empréstimo não encontrado.');if(data.clients.some((c:any)=>c.id===existing.clientId&&c.recoveryArchivedAt))throw Error('Contrato arquivado. Restaure o cliente antes de editar.');
 const l=a.loan;if(!l||l.id!==existing.id)throw Error('Dados do empréstimo inválidos.');
 const linkedAgreement=data.agreements.some((g:any)=>g.loanId===existing.id&&!g.deleted&&!['Quitado','Cancelado'].includes(g.status));
 const protectedIds=new Set<string>(existing.installments.filter((p:any)=>p.paid>0).map((p:any)=>p.id));
 for(const payment of data.payments.filter((p:any)=>p.loanId===existing.id)){if(payment.installmentId)protectedIds.add(payment.installmentId);for(const touched of payment.touched||[])if(touched?.id)protectedIds.add(touched.id);}
 const protectedRows=existing.installments.filter((p:any)=>protectedIds.has(p.id));
 if(l.clientId!==undefined&&l.clientId!==existing.clientId)throw Error('O cliente vinculado ao histórico não pode ser trocado.');
 const updates=l.dueDates||{};if(!updates||typeof updates!=='object'||Array.isArray(updates))throw Error('Vencimentos inválidos.');
 const allowed=new Set(['id','clientId','principal','rate','n','start','initial','period','system','mode','notes','referredBy','dueDates','paidCount','creationToken']);
 if(Object.keys(l).some(k=>!allowed.has(k)))throw Error('Dados de edição inválidos.');
 const hasFinancialChanged=(l.principal!==undefined&&Number(l.principal)!==Number(existing.principal))||(l.rate!==undefined&&Number(l.rate)!==Number(existing.rate))||(l.n!==undefined&&Number(l.n)!==existing.installments.length)||(l.start!==undefined&&l.start!==existing.installments.find((p:any)=>!protectedIds.has(p.id))?.due)||(l.system!==undefined&&l.system!==(existing.system||'Simples'))||(l.mode!==undefined&&l.mode!==(existing.mode||'Parcelas'));
 if(linkedAgreement&&hasFinancialChanged)throw Error('Este empréstimo possui acordo ativo. Edite o acordo vinculado para alterar as parcelas futuras; o histórico original será preservado.');
 const oldPending=existing.installments.filter((p:any)=>!protectedIds.has(p.id));
 if(hasFinancialChanged){
  const principal=amount(l.principal??existing.principal),rate=Number(l.rate??existing.rate),system=l.system||existing.system||'Simples',mode=l.mode||existing.mode||'Parcelas';
  if(!Number.isFinite(rate)||rate<0||rate>100||!Number.isInteger(Number(l.n??existing.installments.length))||Number(l.n??existing.installments.length)<1||Number(l.n??existing.installments.length)>360)throw Error('Verifique valor, juros e quantidade de parcelas.');
  if(protectedRows.length&&(mode!==(existing.mode||'Parcelas')||system!==(existing.system||'Simples')))throw Error('Não é possível trocar o sistema ou modalidade após existir pagamento.');
  const n=Number(l.n??existing.installments.length),pendingCount=n-protectedRows.length;
  if(pendingCount<0)throw Error('A quantidade total não pode ser menor que o número de parcelas protegidas.');
  const capitalAlreadyPaid=mode==='Só Juros'?0:protectedRows.reduce((sum:number,p:any)=>sum+Math.min(Number(p.capital||0),Math.max(0,Number(p.paid||0)-Math.min(Number(p.paid||0),Number(p.interest||0)))),0);
  const remainingPrincipal=principal-capitalAlreadyPaid;
  if(remainingPrincipal<0)throw Error('O novo capital não pode ser menor que o capital já amortizado em parcelas pagas.');
  if(pendingCount===0&&remainingPrincipal>0)throw Error('Inclua parcelas futuras para distribuir o saldo de capital.');
  const firstPending=l.start||oldPending[0]?.due||nextDate(protectedRows.at(-1)?.due||today(),1,existing.period||'Mensal');
  const pending=pendingCount&&remainingPrincipal>0?schedule(remainingPrincipal,rate,pendingCount,firstPending,existing.period||'Mensal',system,mode):[];
  const future=pending.map((p:any,i:number)=>({...p,id:oldPending[i]?.id||id(),number:oldPending[i]?.number||((protectedRows.at(-1)?.number||0)+i+1)}));
  existing.principal=principal;existing.rate=rate;existing.system=system;existing.mode=mode;existing.installments=[...protectedRows,...future].sort((x:any,y:any)=>x.number-y.number);
 }
 for(const [pid,due] of Object.entries(updates)){const row=existing.installments.find((p:any)=>p.id===pid);if(!row||protectedIds.has(pid))throw Error('Vencimento inválido: parcelas com pagamentos não podem ser alteradas.');row.due=nextDate(String(due),0);}
 existing.notes=text(l.notes??existing.notes,4000);existing.referredBy=text(l.referredBy??existing.referredBy,150);existing.status=existing.installments.length&&existing.installments.every((p:any)=>p.paid>=p.amount)?'Quitado':'Em andamento';
 }else if(a.type==='loan'){if(a.token!==undefined&&(typeof a.token!=='string'||a.token.length<16||a.token.length>100))throw Error('Identificação do cadastro inválida.');if(a.token&&data.loans.some((l:any)=>l.creationToken===a.token))return data;const l=a.loan;client(l.clientId);const system=l.system||'Simples',mode=l.mode||'Parcelas',paidCount=Number(l.paidCount||0);if(!Number.isInteger(paidCount)||paidCount<0||paidCount>l.n)throw Error('Número de parcelas já pagas inválido.');if(l.initial&&l.initial>l.start)throw Error('Vencimento deve ser posterior à data inicial.');const installments=schedule(l.principal,l.rate,l.n,l.start,l.period,system,mode);for(const p of installments.slice(0,paidCount))p.paid=p.amount;data.loans.unshift({id:id(),...(a.token?{creationToken:a.token}:{}),clientId:l.clientId,kind:l.kind||'Empréstimo',principal:l.principal,rate:l.rate,period:l.period,system,mode,initial:l.initial||today(),created:today(),notes:text(l.notes,4000),referredBy:text(l.referredBy,150),status:paidCount===l.n&&mode!=='Só Juros'?'Quitado':'Em andamento',installments});
 }else if(a.type==='editAgreement'){const index=data.agreements.findIndex((g:any)=>g.id===a.agreement?.id&&!g.deleted);if(index<0)throw Error('Acordo não encontrado.');if(data.clients.some((c:any)=>c.id===data.agreements[index].clientId&&c.recoveryArchivedAt))throw Error('Contrato arquivado. Restaure o cliente antes de editar.');data.agreements[index]=editAgreement(data.agreements[index],a.agreement,data.payments);
 }else if(a.type==='agreement'){const l=data.loans.find((x:any)=>x.id===a.loanId&&!x.deleted);if(!l||loanBalance(l)<=0||l.status==='Renegociado'||data.clients.some((c:any)=>c.id===l.clientId&&c.recoveryArchivedAt))throw Error('Selecione uma dívida em aberto de cliente ativo.');const total=amount(a.amount);const installments=schedule(total,0,a.n,a.start,'Mensal');data.agreements.unshift({id:id(),loanId:l.id,clientId:l.clientId,principal:total,original:loanBalance(l),created:today(),notes:text(a.notes,4000),period:'Mensal',mode:'Parcelas',kind:'Acordo',status:'Em andamento',installments});l.previousStatus=l.status;l.status='Renegociado';
 }else if(a.type==='closeDay'){closeDay(data,a,today());
 }else if(a.type==='reversePayment'){if(!reversePayment(data,a))return data;
 }else if(a.type==='payment'){if(data.payments.some((p:any)=>p.token===a.token))return data;if(!a.token||a.token.length>100)throw Error('Identificação inválida.');const l=(a.agreement?data.agreements:data.loans).find((x:any)=>x.id===a.loanId&&!x.deleted);if(!l||['Quitado','Renegociado'].includes(l.status))throw Error('Dívida encerrada.');if(data.clients.some((c:any)=>c.id===l.clientId&&c.recoveryArchivedAt))throw Error('Cliente na carteira de recuperação. Restaure antes de registrar pagamentos.');const val=amount(a.amount),lateFee=a.lateFee??0;if(!Number.isSafeInteger(lateFee)||lateFee<0||lateFee>1e11||!Number.isSafeInteger(val+lateFee)||val+lateFee>1e11)throw Error('Acréscimo por atraso inválido.');const paymentDate=a.date||today();nextDate(paymentDate,0);if(paymentDate>today())throw Error('Pagamento não pode ter data futura.');const paymentMethod=a.paymentMethod||'Não informado';if(!paymentMethods.includes(paymentMethod))throw Error('Forma de recebimento inválida.');const previous:any={status:l.status,installments:structuredClone(l.installments)};if(Object.hasOwn(l,'capitalSettled'))previous.capitalSettled=l.capitalSettled;let type='Parcela',interestAmount:number|undefined,principalAmortized:number|undefined;const touched:any[]=[];
 if(a.action==='settle'){if(val!==loanBalance(l))throw Error('Valor de quitação mudou. Atualize os dados.');for(const p of l.installments){touched.push({id:p.id,paid:p.paid});p.paid=p.amount;}l.status='Quitado';if(l.mode==='Só Juros')l.capitalSettled=true;type='Quitação';
 }else{const p=l.installments.find((x:any)=>x.id===a.installmentId);if(!p||p.amount<=p.paid)throw Error('Selecione uma parcela com saldo em aberto.');const installmentBalance=p.amount-p.paid,applied=Math.min(val,installmentBalance),extra=val-applied;const currentIndex=l.installments.indexOf(p);const future=l.installments.slice(currentIndex+1);if(extra){if(l.mode!=='Só Juros'&&!future.length)throw Error('Não há parcelas futuras para receber a amortização do excedente.');amortizeFuture(l,future,extra,p);}touched.push({id:p.id,paid:p.paid});interestAmount=(a.agreement||l.mode==='Só Juros')?applied:Math.min(applied,Math.max(0,(p.interest||0)-p.paid));p.paid+=applied;if(l.mode==='Só Juros'){type='Juros';if(l.principal===0){l.status='Quitado';l.capitalSettled=true;}else if(p.paid===p.amount&&!future.length){l.installments.push({...schedule(l.principal,l.rate,1,nextDate(p.due,1,l.period),l.period,l.system,'Só Juros')[0],number:p.number+1});}}else if(l.installments.every((x:any)=>x.paid===x.amount))l.status='Quitado';if(extra)principalAmortized=extra;}
 data.payments.unshift({id:id(),loanId:l.id,clientId:l.clientId,agreement:!!a.agreement,installmentId:a.installmentId||null,amount:val+lateFee,...(lateFee?{baseAmount:val,lateFee}:{}),...(interestAmount!==undefined?{interestAmount}:{}),...(principalAmortized?{principalAmortized}:{}),type,date:a.date||today(),notes:text(a.notes,1000),token:a.token,touched,paymentMethod,undo:{before:previous,after:{status:l.status,capitalSettled:l.capitalSettled,installments:structuredClone(l.installments)}}});
 }else if(a.type==='archiveRecoveryLoan'||a.type==='restoreRecoveryLoan'){
 const list=a.entity==='agreement'?data.agreements:data.loans;
 const l=list.find((x:any)=>x.id===a.loanId&&!x.deleted);
 if(!l)throw Error('Empréstimo ou acordo não encontrado.');
 const c=data.clients.find((x:any)=>x.id===l.clientId&&!x.deleted);
 if(!c||c.recoveryArchivedAt)throw Error('Cliente já está na carteira de recuperação.');
 if(a.type==='archiveRecoveryLoan'){
  if(l.recoveryArchivedAt)return data;
  if(a.confirmation!=='ARQUIVAR')throw Error('Confirme o envio digitando ARQUIVAR.');
  l.recoveryArchivedAt=new Date().toISOString();
  l.recoveryPreviousStatus=l.status;
  l.recoveryReason=text(a.reason,1000);
 }else{
  if(!l.recoveryArchivedAt)return data;
  if(a.confirmation!=='RESTAURAR')throw Error('Confirme a restauração digitando RESTAURAR.');
  delete l.recoveryArchivedAt;delete l.recoveryReason;
  if(l.recoveryPreviousStatus){l.status=l.recoveryPreviousStatus;delete l.recoveryPreviousStatus;}
 }
 data.audit.push({id:id(),type:a.type,clientId:c.id,loanId:l.id,entity:a.entity,date:new Date().toISOString()});
 return data;
 }else if(a.type==='archiveRecoveryClient'||a.type==='restoreRecoveryClient'){
 const c=data.clients.find((x:any)=>x.id===a.clientId&&!x.deleted);
 if(!c)throw Error('Cliente não encontrado.');
 if(a.type==='archiveRecoveryClient'){
  if(c.recoveryArchivedAt)return data;
  if(a.confirmation!=='ARQUIVAR')throw Error('Confirme o arquivamento digitando ARQUIVAR.');
  c.recoveryPreviousStatus=c.status;
  c.status='Bloqueado';
  c.recoveryArchivedAt=new Date().toISOString();
  c.recoveryReason=text(a.reason,1000);
 }else{
  if(!c.recoveryArchivedAt)return data;
  if(a.confirmation!=='RESTAURAR')throw Error('Confirme a restauração digitando RESTAURAR.');
  delete c.recoveryArchivedAt;
  delete c.recoveryReason;
  c.status=c.recoveryPreviousStatus==='Bloqueado'?'Bloqueado':'Ativo';
  delete c.recoveryPreviousStatus;
 }
 data.audit.push({id:id(),type:a.type,clientId:c.id,date:new Date().toISOString()});
 return data;
 }else if(a.type==='archive'){const list=a.entity==='client'?data.clients:a.entity==='agreement'?data.agreements:data.loans;const item=list.find((x:any)=>x.id===a.id);if(!item)throw Error('Registro não encontrado.');if(a.entity==='client'&&[...data.loans,...data.agreements].some((l:any)=>l.clientId===a.id&&!l.deleted&&loanBalance(l)>0))throw Error('Cliente possui dívidas em aberto. Bloqueie o cadastro se necessário.');if(a.entity==='agreement'&&data.payments.some((p:any)=>p.agreement&&p.loanId===a.id))throw Error('Acordo com pagamentos não pode ser arquivado; o vínculo do recebimento deve permanecer disponível.');item.deleted=true;if(a.entity==='agreement'){const l=data.loans.find((x:any)=>x.id===item.loanId);if(l)l.status=l.previousStatus||'Em andamento';}
 }else throw Error('Operação inválida.');data.audit.push({id:id(),type:a.type,date:new Date().toISOString()});return data;
}
