import {money,displayDate} from './reports';
const labels:Record<string,string>={name:'Nome',referredBy:'Quem indicou',status:'Status',phone:'Telefone',email:'E-mail',notes:'Observações',principal:'Valor principal',rate:'Taxa de juros',system:'Sistema',mode:'Modo',period:'Periodicidade',initial:'Data inicial',deleted:'Arquivado',city:'Cidade',street:'Rua',number:'Número',district:'Bairro',state:'Estado',cep:'CEP',complement:'Complemento',document:'Documento'};
export const activityNames:Record<string,string>={importFinancial:'Carteira importada do Hércules',resetFinancial:'Carteira financeira zerada',importClients:'Clientes importados',client:'Cliente cadastrado/atualizado',loan:'Empréstimo cadastrado',editLoan:'Empréstimo editado',agreement:'Acordo criado',editAgreement:'Acordo editado',payment:'Pagamento registrado',reversePayment:'Pagamento estornado',closeDay:'Fechamento do dia registrado',archive:'Registro arquivado',restore:'Backup restaurado'};
export function enrichActivity(before:any,after:any,action:any,actor:string){
 if((after.audit?.length||0)<=(before.audit?.length||0))return after;
 const event=after.audit.at(-1);let entity='',record:any,old:any;
 if(action.type==='client'){entity='Cliente';record=after.clients.find((c:any)=>c.id===action.client.id)||after.clients.find((c:any)=>!before.clients.some((b:any)=>b.id===c.id));old=before.clients.find((c:any)=>c.id===record?.id)}
 if(['loan','editLoan'].includes(action.type)){entity='Empréstimo';record=action.type==='editLoan'?after.loans.find((l:any)=>l.id===action.loan.id):after.loans.find((l:any)=>!before.loans.some((b:any)=>b.id===l.id));old=before.loans.find((l:any)=>l.id===record?.id)}
 if(action.type==='agreement'){entity='Acordo';record=after.agreements.find((l:any)=>!(before.agreements||[]).some((b:any)=>b.id===l.id))}
 if(action.type==='editAgreement'){entity='Acordo';record=after.agreements.find((g:any)=>g.id===action.agreement.id);old=before.agreements.find((g:any)=>g.id===record?.id)}
 if(action.type==='payment'){entity='Pagamento';record=after.payments.find((p:any)=>p.token===action.token)}
 if(action.type==='reversePayment'){entity='Pagamento';record=after.payments.find((p:any)=>p.id===action.paymentId)}
 if(action.type==='archive'){entity=action.entity==='client'?'Cliente':action.entity==='agreement'?'Acordo':'Empréstimo';const key=action.entity==='client'?'clients':action.entity==='agreement'?'agreements':'loans';record=after[key].find((r:any)=>r.id===action.id);old=(before[key]||[]).find((r:any)=>r.id===action.id)}
 const clientId=entity==='Cliente'?record?.id:record?.clientId,client=after.clients.find((c:any)=>c.id===clientId);
 Object.assign(event,{actor,entity,entityId:record?.id,clientId,clientName:client?.name||'',summary:action.type==='client'?(old?'Cliente atualizado':'Cliente cadastrado'):activityNames[action.type],changes:[]});
 if(action.type==='closeDay'){const c=after.dayClosings[0];event.entity='Fechamento';event.entityId=c.id;event.changes=[{field:'Dia',after:displayDate(c.date)},{field:'Total registrado',after:money(c.expected)},{field:'Total conferido',after:money(c.actual)},{field:'Diferença',after:money(c.difference)}];}
 if(action.type==='reversePayment'){event.summary=`Pagamento de ${money(record.amount)} estornado`;event.changes=[{field:'Motivo',after:record.reversalReason},{field:'Valor retirado dos recebimentos',after:money(record.amount)}];}
 if(action.type==='importFinancial'){event.entity='Carteira';event.changes=['clients','loans','agreements','payments'].map((k,i)=>({field:['Clientes','Empréstimos','Acordos','Pagamentos'][i],before:String((before[k]||[]).length),after:String((after[k]||[]).length)}));}
 if(action.type==='resetFinancial'){event.entity='Carteira';event.changes=['loans','agreements','payments'].map((k,i)=>({field:['Empréstimos','Acordos','Pagamentos'][i],before:String((before[k]||[]).length),after:'0'}));}
 if(action.type==='importClients'){event.entity='Clientes';event.summary=`${after.clients.length-before.clients.length} clientes importados do Hércules`;event.changes=[{field:'Clientes',before:String(before.clients.length),after:String(after.clients.length)}];}
 if(old&&record){for(const key of Object.keys(labels)){if(JSON.stringify(old[key]??'')!==JSON.stringify(record[key]??''))event.changes.push({field:labels[key],before:key==='principal'?money(old[key]||0):String(old[key]??'—'),after:key==='principal'?money(record[key]||0):String(record[key]??'—')})}
 if(old.installments&&record.installments){const schedule=(l:any)=>l.installments.map((p:any)=>`${p.number}: ${displayDate(p.due)} / ${money(p.amount)}`).join('; ');if(schedule(old)!==schedule(record))event.changes.push({field:'Parcelas e vencimentos',before:schedule(old),after:schedule(record)})}}
 if(record&&action.type==='payment'){
  const contract=[...after.loans,...after.agreements].find(l=>l.id===record.loanId),installment=contract?.installments.find((p:any)=>p.id===record.installmentId);
  record.receipt={clientName:client?.name||'Cliente não encontrado',registeredAt:event.date,origin:record.agreement?'Acordo':'Empréstimo',installment:record.type==='Quitação'?'Quitação':installment?.number||'—',due:record.type==='Quitação'?'':installment?.due||''};
  event.summary=`Pagamento de ${money(record.amount)} registrado`;event.changes=[{field:'Data do recebimento',after:displayDate(record.date)},{field:'Valor recebido',after:money(record.amount)}];if(record.principalAmortized)event.changes.push({field:'Aplicado à parcela',after:money(record.interestAmount||0)},{field:'Amortização extra de capital',after:money(record.principalAmortized)});if(record.lateFee)event.changes.push({field:'Acréscimo por atraso',after:money(record.lateFee)});
 }
 return after;
}
