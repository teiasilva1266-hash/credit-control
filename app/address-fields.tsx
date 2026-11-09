'use client';
import {useEffect,useRef,useState} from 'react';
import {readApiJson} from '../lib/api-client';
const format=(s:string)=>s.replace(/\D/g,'').slice(0,8).replace(/^(\d{5})(\d)/,'$1-$2');
export default function AddressFields({client}:{client?:any}){
 const [values,setValues]=useState<Record<string,string>>(()=>Object.fromEntries(['cep','street','number','complement','district','city','state'].map(k=>[k,k==='cep'?format(client?.[k]||''):client?.[k]||'']))),[changed,setChanged]=useState(false),[message,setMessage]=useState('Digite o CEP para preencher o endereço.'),[loading,setLoading]=useState(false),[retry,setRetry]=useState(0);
 const currentCep=useRef(values.cep),edited=useRef(new Set<string>());
 useEffect(()=>{
  if(!changed)return;
  const cep=values.cep.replace(/\D/g,'');
  if(cep.length!==8){setLoading(false);setMessage('Informe os 8 dígitos do CEP.');return;}
  const controller=new AbortController();let active=true;setLoading(true);setMessage('Consultando CEP…');
  const timer=setTimeout(async()=>{try{
   const result=await readApiJson(await fetch('/api/cep?cep='+cep,{signal:controller.signal,credentials:'same-origin',headers:{Accept:'application/json'}}));
   if(!active||currentCep.current.replace(/\D/g,'')!==cep)return;
   setValues(old=>({...old,...Object.fromEntries(['street','district','city','state'].filter(k=>!edited.current.has(k)).map(k=>[k,result[k]||'']))}));
   setMessage(result.street&&result.district?'Endereço preenchido. Informe o número e, se necessário, o complemento.':'CEP localizado. Complete os campos de endereço que não foram informados.');
  }catch(e:any){if(active&&!controller.signal.aborted)setMessage(e.message||'Consulta indisponível. Preencha manualmente.');}finally{if(active)setLoading(false)}},300);
  return()=>{active=false;clearTimeout(timer);controller.abort();};
 },[values.cep,changed,retry]);
 function change(key:string,value:string){if(key==='cep'){const cep=format(value);currentCep.current=cep;edited.current.clear();setValues(old=>({...old,cep}));setChanged(true);}else{edited.current.add(key);setValues(old=>({...old,[key]:value}));}}
 return <><h3>Endereço</h3><label>CEP<input name="cep" inputMode="numeric" autoComplete="postal-code" maxLength={9} value={values.cep} onChange={e=>change('cep',e.target.value)} aria-describedby="cep-message"/></label><p id="cep-message" role="status" aria-live="polite">{message}</p><button type="button" disabled={loading||values.cep.replace(/\D/g,'').length!==8} onClick={()=>{setChanged(true);edited.current.clear();setRetry(r=>r+1)}}>{loading?'Consultando…':'Consultar CEP'}</button><div className="form-grid">{[['street','Rua / Avenida'],['number','Número'],['complement','Complemento'],['district','Bairro'],['city','Cidade'],['state','Estado']].map(([key,label])=><label key={key}>{label}<input name={key} maxLength={key==='state'?2:150} value={values[key]} onChange={e=>change(key,e.target.value)}/></label>)}</div><label>E-mail<input name="email" type="email" defaultValue={client?.email}/></label></>;
}
