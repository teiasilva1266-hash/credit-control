// Import a reconciled snapshot, never replay historic receipts against current balances.
const origin=(v:any)=>typeof v==='string'&&/^hercules:[a-zA-Z0-9:_-]{1,160}$/.test(v);
const cents=(v:any)=>Number.isSafeInteger(v)&&v>=0&&v<=1e11;
const date=(v:any)=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!isNaN(Date.parse(v+'T12:00:00Z'))&&new Date(v+'T12:00:00Z').toISOString().slice(0,10)===v;
export function planFinancialImport(existing:any,input:any){
 if(input?.format!=='credit-control-financial-v1'||typeof input.batchId!=='string'||input.batchId.length>150)throw Error('Arquivo de migração inválido.');
 for(const k of ['clients','loans','agreements','payments'])if(!Array.isArray(input[k])||input[k].length>5000)throw Error('Lista de registros inválida.');
 if(existing.migrations?.some((m:any)=>m.batchId===input.batchId))return {alreadyImported:true,added:{clients:[],loans:[],agreements:[],payments:[]},summary:existing.migrations.find((m:any)=>m.batchId===input.batchId).summary};
 if(existing.loans.length||(existing.agreements||[]).length||existing.payments.length)throw Error('A carteira já possui registros financeiros. Revise antes de mesclar outra migração.');
 const added:any={clients:[],loans:[],agreements:[],payments:[]},clientMap=new Map(),loanMap=new Map(),agreementMap=new Map(),seen=new Set();
 for(const c of input.clients){
  if(!origin(c.sourceId)||seen.has(c.sourceId)||typeof c.name!=='string'||!c.name.trim()||typeof c.document!=='string')throw Error('Cliente inválido ou repetido.');seen.add(c.sourceId);
  const matches=existing.clients.filter((e:any)=>e.sourceId===c.sourceId||(!e.sourceId&&e.document&&e.document.replace(/\D/g,'')===c.document.replace(/\D/g,'')));
  if(matches.length>1)throw Error('Mais de um cadastro corresponde a '+c.name+'.');
  if(matches.length){clientMap.set(c.sourceId,matches[0]);continue;}
  const record={...c,id:c.sourceId,importedDocument:true};added.clients.push(record);clientMap.set(c.sourceId,record);
 }
 const validateContract=(r:any,isAgreement:boolean)=>{
  if(!origin(r.sourceId)||seen.has(r.sourceId))throw Error('Contrato inválido ou repetido.');seen.add(r.sourceId);
  const c=clientMap.get(r.clientSourceId);if(!c||c.deleted)throw Error('Contrato vinculado a cliente ausente ou arquivado: '+(c?.name||r.clientSourceId));
  if(!cents(r.principal)||r.principal<=0||!Number.isFinite(r.rate)||r.rate<0||r.rate>100||!['Só Juros','Parcelas'].includes(r.mode)||!['Simples','Price','SAC'].includes(r.system)||!['Mensal','Semanal','Quinzenal'].includes(r.period)||!['Em andamento','Quitado','Renegociado'].includes(r.status)||!date(r.created)||!date(r.initial))throw Error('Valores ou datas inválidos no contrato de '+c.name);
  if(!Array.isArray(r.installments)||!r.installments.length||r.installments.length>360)throw Error('Parcelas inválidas.');
  const ids=new Set();let total=0;
  r.installments.forEach((p:any,i:number)=>{if(!origin(p.id)||ids.has(p.id)||p.number!==i+1||!date(p.due)||![p.amount,p.paid,p.interest,p.capital].every(cents)||p.amount!==p.capital+p.interest||p.paid>p.amount)throw Error('Parcela inconsistente.');ids.add(p.id);total+=p.amount;});
  if(isAgreement&&(r.mode!=='Parcelas'||r.rate!==0||r.status==='Renegociado'||r.installments.some((p:any)=>p.interest!==0)||total!==r.principal||!cents(r.original)))throw Error('Acordo deve ter parcelas fixas sem juros.');
  if(r.mode==='Parcelas'&&!isAgreement&&r.installments.reduce((s:number,p:any)=>s+p.capital,0)!==r.principal)throw Error('Capital das parcelas não confere.');
  if(r.capitalSettled!==undefined&&typeof r.capitalSettled!=='boolean')throw Error('Confirmação de quitação do capital inválida.');
  // In loans marked Só Juros, installment receipts pay interest only. A legacy
  // status such as Quitado/Completed must not close the principal without
  // explicit evidence of a capital settlement.
  const status=r.mode==='Só Juros'&&r.status==='Quitado'&&r.capitalSettled!==true?'Em andamento':r.status;
  return {...r,status,id:r.sourceId,clientId:c.id};
 };
 for(const r of input.loans){const record=validateContract(r,false);loanMap.set(r.sourceId,record);added.loans.push(record);}
 for(const r of input.agreements){const record=validateContract(r,true),parent=loanMap.get(r.loanSourceId);if(!parent||parent.clientId!==record.clientId||parent.status!=='Renegociado')throw Error('Acordo sem empréstimo renegociado correspondente.');if(added.agreements.some((a:any)=>a.loanId===parent.id))throw Error('Dois acordos para a mesma dívida.');record.loanId=parent.id;agreementMap.set(r.sourceId,record);added.agreements.push(record);}
 for(const l of added.loans)if(l.status==='Renegociado'&&!added.agreements.some((a:any)=>a.loanId===l.id))throw Error('Empréstimo renegociado sem acordo.');
 for(const p of input.payments){
  if(!origin(p.sourceId)||seen.has(p.sourceId)||!cents(p.amount)||p.amount<=0||!date(p.date)||!['Juros','Parcela','Quitação'].includes(p.type)||(p.interestAmount!==undefined&&(!cents(p.interestAmount)||p.interestAmount>p.amount)))throw Error('Pagamento inválido ou repetido.');seen.add(p.sourceId);
  const contract=p.agreement?agreementMap.get(p.contractSourceId):loanMap.get(p.contractSourceId);
  if(!contract&&!p.unresolvedSourceLoanId)throw Error('Pagamento sem vínculo nem identificação da pendência.');
  if(p.agreement&&!contract)throw Error('Pagamento de acordo sem acordo correspondente.');
  added.payments.push({...p,id:p.sourceId,token:p.sourceId,loanId:contract?.id||'',clientId:contract?.clientId||'',installmentId:null,touched:[],importedHistorical:true});
 }
 // A historical payment explicitly classified as Quitação and covering at
 // least the original principal is evidence that the capital was returned.
 for(const loan of added.loans){
  if(loan.mode==='Só Juros'&&loan.capitalSettled!==true&&added.payments.some((p:any)=>!p.agreement&&p.loanId===loan.id&&p.type==='Quitação'&&p.amount>=loan.principal)){
   loan.capitalSettled=true;loan.status='Quitado';
  }
 }
 const total=(rows:any[])=>rows.reduce((s,r)=>s+r.amount,0),balance=(r:any)=>r.status==='Renegociado'||(r.status==='Quitado'&&(r.mode!=='Só Juros'||r.capitalSettled===true))?0:r.installments.reduce((s:number,p:any)=>s+p.amount-p.paid,0)+(r.mode==='Só Juros'&&r.capitalSettled!==true?r.principal:0);
 const summary={clients:added.clients.length,loans:added.loans.length,agreements:added.agreements.length,payments:added.payments.length,paymentsTotal:total(added.payments),unlinkedPayments:added.payments.filter((p:any)=>!p.loanId).length,unlinkedAmount:total(added.payments.filter((p:any)=>!p.loanId)),agreementBalance:added.agreements.reduce((s:number,r:any)=>s+balance(r),0),loanBalance:added.loans.reduce((s:number,r:any)=>s+balance(r),0)};
 for(const key of ['loans','agreements','payments','paymentsTotal','unlinkedPayments','unlinkedAmount','agreementBalance','loanBalance'])if(summary[key as keyof typeof summary]!==input.control?.[key])throw Error('A conferência não fechou: '+key);
 return {alreadyImported:false,added,summary};
}
export function importFinancial(existing:any,input:any){const plan=planFinancialImport(existing,input);if(plan.alreadyImported)return existing;for(const k of ['clients','loans','agreements','payments']){existing[k]??=[];existing[k].push(...plan.added[k]);}existing.payments.sort((a:any,b:any)=>b.date.localeCompare(a.date));existing.migrations??=[];existing.migrations.push({batchId:input.batchId,date:new Date().toISOString(),summary:plan.summary,notes:input.notes||''});return existing;}
