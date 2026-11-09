export function protectedAgreementIds(agreement:any,payments:any[]){
 const ids=new Set<string>(agreement.installments.filter((p:any)=>p.paid>0).map((p:any)=>p.id));
 for(const payment of payments.filter(p=>p.loanId===agreement.id)){
  if(payment.installmentId)ids.add(payment.installmentId);
  for(const p of payment.touched||[])ids.add(p.id);
 }
 return ids;
}
const validDate=(s:any)=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!isNaN(Date.parse(s+'T12:00:00Z'))&&new Date(s+'T12:00:00Z').toISOString().slice(0,10)===s;
export function editAgreement(existing:any,input:any,payments:any[]){
 if(!existing||existing.deleted)throw Error('Acordo não encontrado.');
 if(!input||Object.keys(input).some(k=>!['id','notes','installments','dueDates'].includes(k)))throw Error('A edição não pode alterar o cliente, pagamentos ou vínculo do acordo.');
 const notes=String(input.notes??existing.notes??'').trim().slice(0,4000);
 const dueDates=input.dueDates??{};
 if(typeof dueDates!=='object'||Array.isArray(dueDates))throw Error('Vencimentos inválidos.');
 for(const [id,due] of Object.entries(dueDates)){
  const row=existing.installments.find((p:any)=>p.id===id);
  if(!row||row.paid>=row.amount||!validDate(due)||['Quitado','Renegociado'].includes(existing.status))throw Error('Só é possível alterar vencimentos de parcelas em aberto.');
 }
 const withDates=(rows:any[])=>rows.map(p=>dueDates[p.id]?{...p,due:dueDates[p.id]}:p).sort((a,b)=>a.due.localeCompare(b.due)||a.number-b.number);
 if(input.installments===undefined)return {...existing,notes,installments:withDates(existing.installments)};
 if(existing.status==='Quitado'||existing.status==='Renegociado')throw Error('Acordo encerrado permite somente editar observações.');
 if(!Array.isArray(input.installments)||input.installments.length>360)throw Error('Quantidade de parcelas inválida.');
 const protectedIds=protectedAgreementIds(existing,payments),byId=new Map<string,any>(existing.installments.map((p:any)=>[p.id,p])),seen=new Set<string>();
 let nextNumber=Math.max(0,...existing.installments.map((p:any)=>p.number));
 const editable=input.installments.map((p:any)=>{
  if(!p||Object.keys(p).some(k=>!['id','amount','due'].includes(k)))throw Error('Dados de parcela inválidos.');
  if(p.id&&(!byId.has(p.id)||protectedIds.has(p.id)||seen.has(p.id)))throw Error('Parcela inválida, repetida ou com pagamento protegido.');
  if(p.id)seen.add(p.id);
  if(!Number.isSafeInteger(p.amount)||p.amount<1||p.amount>1e11||!validDate(p.due))throw Error('Informe valor positivo e vencimento válido em cada parcela.');
  const previous=p.id?byId.get(p.id):null;
  return {...previous,id:previous?.id||crypto.randomUUID(),number:previous?.number||++nextNumber,due:p.due,amount:p.amount,capital:p.amount,interest:0,paid:0};
 });
 const protectedRows=existing.installments.filter((p:any)=>protectedIds.has(p.id));
 const installments=withDates([...protectedRows,...editable]);
 if(!installments.length||installments.length>360)throw Error('O acordo precisa conter entre 1 e 360 parcelas, incluindo as protegidas.');
 const principal=installments.reduce((sum,p)=>sum+p.amount,0);
 if(!Number.isSafeInteger(principal)||principal>1e11)throw Error('Valor total do acordo excede o limite.');
 return {...existing,notes,installments,principal,status:installments.every(p=>p.paid===p.amount)?'Quitado':'Em andamento'};
}
