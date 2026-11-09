'use client';
import {useState} from 'react';
import {planClientImport} from '../lib/client-import';
export default function ClientImport({clients,busy,onSave}:{clients:any[],busy:boolean,onSave:(a:any)=>Promise<void>}){
 const [open,setOpen]=useState(false),[raw,setRaw]=useState('');
 let plan:any=null,error='';if(raw)try{plan=planClientImport(clients,JSON.parse(raw))}catch(e:any){error=e.message}
 return <section className="panel"><div className="panel-body"><button disabled={busy} onClick={()=>setOpen(!open)}>Importar somente clientes</button>{open&&<div><p>Importe os cadastros do Hércules nesta conta. O backup automático é criado antes da gravação. Empréstimos, pagamentos e acordos não fazem parte desta importação.</p><label>Dados dos clientes (JSON)<textarea aria-label="Dados dos clientes (JSON)" rows={5} style={{width:'100%'}} value={raw} disabled={busy} onChange={e=>setRaw(e.target.value)}/></label>{error&&<p role="alert">{error}</p>}{plan&&<><p>{plan.added.length} novos clientes · {plan.skipped.length} já importados · {plan.documentWarnings} documentos para conferência</p><p>Os documentos e demais campos serão preservados como vieram da origem.</p><button className="primary" disabled={busy||!plan.added.length} onClick={()=>onSave({type:'importClients',clients:JSON.parse(raw)})}>{busy?'Importando…':`Importar ${plan.added.length} clientes`}</button></>}</div>}</div></section>;
}
