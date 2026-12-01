'use client';

import {useEffect,useState} from 'react';

type TransferState={role:'source'|'target'|'history';status:string;expiresAt?:number;completedAt?:number;destination?:{name:string;email:string}}|null;
async function api(path:string,init?:RequestInit):Promise<any>{
 const response=await fetch(path,{...init,credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json','Content-Type':'application/json',...(init?.headers||{})}});
 const value:any=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(value.error||'Não foi possível concluir a solicitação.');
 return value;
}

export default function TransferPanel({displayName,email}:{displayName:string,email:string}){
 const [transfer,setTransfer]=useState<TransferState>(null);
 const [transferredOut,setTransferredOut]=useState(false);
 const [code,setCode]=useState('');
 const [enteredCode,setEnteredCode]=useState('');
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [notice,setNotice]=useState('');
 async function refresh(){
  const value=await api('/api/account-transfer',{headers:{Accept:'application/json'}});
  setTransfer(value.transfer||null);setTransferredOut(!!value.transferredOut);
 }
 useEffect(()=>{refresh().catch(e=>setError(e.message));},[]);
 async function submit(action:string,extra:Record<string,unknown>={}){
  setBusy(true);setError('');setNotice('');
  try{
   const value=await api('/api/account-transfer',{method:'POST',body:JSON.stringify({action,...extra})});
   if(value.code)setCode(value.code);
   if(value.message)setNotice(value.message);
   if(value.status==='completed')setNotice(value.message);
   await refresh();
   return true;
  }catch(e:any){setError(e.message||'Não foi possível concluir a solicitação.');return false}
  finally{setBusy(false)}
 }
 const sourceActive=transfer?.role==='source'&&(transfer.status==='pending'||transfer.status==='accepted');
 const targetActive=transfer?.role==='target'&&transfer.status==='accepted';
 return <section style={{marginTop:24,border:'1px solid #cbd5e1',borderRadius:12,padding:24}}>
  <h2>Transferir administração</h2>
  <p>Esta ação transfere clientes, empréstimos, pagamentos e o acesso aos backups para outra conta ChatGPT.</p>
  <p><strong>Conta atual:</strong> {displayName} ({email})</p>
  {error&&<p role="alert" style={{color:'#b42318'}}>{error}</p>}
  {notice&&<p role="status" style={{color:'#067647'}}>{notice}</p>}
  {transferredOut&&<p>Esta conta já transferiu os dados. Entre na conta de destino para continuar.</p>}
  {!transferredOut&&sourceActive&&transfer?.status==='pending'&&<>
   <p>Aguardando a outra conta confirmar o código. O código aparece somente nesta tela, logo após ser criado. Se você o perder, cancele e gere outro.</p>
   {code&&<p><strong>Código de uso único:</strong> <code style={{userSelect:'all',wordBreak:'break-all'}}>{code}</code></p>}
   <button disabled={busy} onClick={()=>submit('cancel')}>Cancelar transferência</button>
  </>}
  {!transferredOut&&sourceActive&&transfer?.status==='accepted'&&<>
   <p>A outra conta confirmou. Confira o destino antes de finalizar:</p>
   {transfer.destination&&<p><strong>Conta de destino:</strong> {transfer.destination.name} ({transfer.destination.email})</p>}
   <p>Ao continuar, seus dados serão movidos para essa conta.</p>
   <button disabled={busy} onClick={()=>submit('complete')}>{busy?'Concluindo…':'Transferir agora'}</button>
   <button disabled={busy} onClick={()=>submit('cancel')} style={{marginLeft:8}}>Cancelar</button>
  </>}
  {!transferredOut&&targetActive&&<p>Código confirmado. A transferência aguarda a confirmação final da conta atual.</p>}
  {!transferredOut&&!sourceActive&&!targetActive&&transfer?.status==='completed'&&<p>A transferência desta conta foi concluída.</p>}
  {!transferredOut&&!sourceActive&&!targetActive&&transfer?.status!=='completed'&&<>
   <button disabled={busy} onClick={()=>submit('start')}>{busy?'Gerando…':'Gerar código para outra conta'}</button>
   <form onSubmit={e=>{e.preventDefault();submit('accept',{code:enteredCode});}} style={{marginTop:20}}>
    <label htmlFor="transfer-code">Se esta é a conta de destino, digite o código recebido</label>
    <div style={{display:'flex',gap:8,marginTop:8,flexWrap:'wrap'}}>
     <input id="transfer-code" value={enteredCode} onChange={e=>setEnteredCode(e.target.value)} autoComplete="one-time-code" spellCheck={false} style={{minWidth:260,padding:10}}/>
     <button type="submit" disabled={busy||enteredCode.trim().length===0}>{busy?'Confirmando…':'Confirmar esta conta'}</button>
    </div>
   </form>
  </>}
  <p style={{marginTop:16,fontSize:13,color:'#475467'}}>O código expira em 15 minutos. A conta de destino precisa estar vazia. A transferência só ocorre depois que ambas as contas confirmam.</p>
 </section>;
}
