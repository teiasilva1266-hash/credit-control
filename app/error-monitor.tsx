'use client';
import {Component,useEffect,useLayoutEffect,useState} from 'react';
import {errorCodes,type Incident} from '../lib/error-monitor';

import {recoverRequest} from '../lib/recovery-agent';
import {firebaseFetch} from '../lib/firebase-session';
let sender:typeof fetch|undefined;
const recentlySent=new Map<string,number>();
export async function reportIncident(event:Incident,force=false){
 const key=JSON.stringify(event),now=Date.now();
 if(!force&&now-(recentlySent.get(key)||0)<10000)return true;
 recentlySent.set(key,now);
 try{const r=await firebaseFetch('/api/firebase/errors',{method:'POST',headers:{'Content-Type':'application/json'},body:key,keepalive:true});if(!r.ok)throw Error();return true;}
 catch{recentlySent.delete(key);window.dispatchEvent(new Event('cc-monitor-unavailable'));return false;}
}
export function ErrorCapture(){
 useLayoutEffect(()=>{
  const original=window.fetch;sender=original.bind(window);
  const wrapped:typeof fetch=async(input,init)=>{
   let area:Incident['area']|null=null;
   try{const u=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url,location.href);if(u.origin===location.origin)area=u.pathname==='/api/firebase/data'?'dados':u.pathname==='/api/firebase/backups'?'backups':null;}catch{}
   try{
    const response=area?await recoverRequest(original.bind(window),input,init,area,e=>{void reportIncident(e)}):await original.call(window,input,init);
    if(area){
     if(response.ok&&response.headers.get('content-type')?.includes('application/json')&&!new URL(response.url||'/api/firebase/data',location.href).searchParams.has('download')){
      void response.clone().json().then((body:any)=>{if(body.backupWarning||body.warning)void reportIncident({code:'backup',area:'backups',status:0});}).catch(()=>{});
     }
    }return response;
   }catch(error){throw error;}
  };
  window.fetch=wrapped;
  const runtime=()=>{void reportIncident({code:'runtime',area:'tela',status:0});};
  const promise=()=>{void reportIncident({code:'promise',area:'tela',status:0});};
  const online=()=>window.dispatchEvent(new Event('cc-agent-reconnect'));
  window.addEventListener('online',online);window.addEventListener('error',runtime);window.addEventListener('unhandledrejection',promise);
  return()=>{if(window.fetch===wrapped)window.fetch=original;sender=undefined;window.removeEventListener('online',online);window.removeEventListener('error',runtime);window.removeEventListener('unhandledrejection',promise);};
 },[]);return null;
}
export class ScreenBoundary extends Component<{children:React.ReactNode},{failed:boolean; recorded:boolean|null}>{
 state={failed:false,recorded:null as boolean|null};
 retried=false;timer:ReturnType<typeof setTimeout>|undefined;
 componentWillUnmount(){clearTimeout(this.timer);}
 static getDerivedStateFromError(){return {failed:true};}
 componentDidCatch(){void reportIncident({code:'runtime',area:'tela',status:0}).then(recorded=>this.setState({recorded}));if(!this.retried){this.retried=true;void reportIncident({code:'retry',area:'tela',status:0});this.timer=setTimeout(()=>this.setState({failed:false}),500);}else void reportIncident({code:'unresolved',area:'tela',status:0});}
 render(){return this.state.failed?<main className="monitor-fallback"><h1>Não foi possível exibir esta tela</h1><p>{this.state.recorded===true?'A falha foi registrada no Agente de recuperação.':this.state.recorded===false?'O receptor também está indisponível. A falha não pôde ser registrada.':'Tentando registrar a falha…'}</p><p>Recarregue e confira o histórico de pagamentos antes de repetir uma operação.</p><button onClick={()=>location.reload()}>Recarregar aplicativo</button></main>:this.props.children;}
}
export default function RecoveryAgent(){
 const [items,setItems]=useState<any[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 async function load(){setLoading(true);setError('');try{const r=await firebaseFetch('/api/firebase/errors',{cache:'no-store'});const j:any=await r.json();if(!r.ok)throw Error(j.error);setItems(j.items);}catch{setError('Não foi possível consultar o receptor. Tente novamente.');}finally{setLoading(false);}}
 useEffect(()=>{void load();const unavailable=()=>setError('Não foi possível enviar uma falha ao receptor. Verifique a conexão; esse evento não foi guardado.');window.addEventListener('cc-monitor-unavailable',unavailable);return()=>window.removeEventListener('cc-monitor-unavailable',unavailable);},[]);
 async function test(){setBusy(true);setNotice('');const ok=await reportIncident({code:'test',area:'tela',status:0},true);if(ok){await load();setNotice('Teste recebido e guardado com sucesso.');}else setError('Teste não recebido. Verifique a conexão e tente novamente.');setBusy(false);}
 async function review(item:any){setBusy(true);try{const r=await firebaseFetch('/api/firebase/errors',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'review',key:item.fingerprint,lastSeen:item.last_seen})});if(!r.ok)throw Error();await load();}catch{setError('Não foi possível marcar o registro. Atualize a lista e tente novamente.');}finally{setBusy(false);}}
 const date=(s:string)=>new Date(s).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'});
 return <section className="panel"><h2>Agente interno de recuperação</h2><div className="panel-body">
  <p>Ativo enquanto o aplicativo está aberto. Tenta recuperar leituras interrompidas uma vez, recarrega os dados quando a conexão volta e tenta reabrir uma tela com falha. Registra as tentativas e os resultados na sua conta.</p>
  <p className="muted">Somente códigos técnicos, área, quantidade e data/hora de Brasília. Repetições em até 10 segundos são agrupadas. Não registra nomes, valores, mensagens digitadas ou senhas. Não repete pagamentos, exclusões ou restaurações. É um agente de recuperação programado, gratuito e sem IA externa; erros de código persistentes precisam de correção técnica.</p>
  <div className="toolbar"><button onClick={load} disabled={loading||busy}>Atualizar registros</button><button onClick={test} disabled={busy}>Testar receptor</button></div>
  {error&&<p className="error" role="alert">{error}</p>}{notice&&<p className="success" role="status">{notice}</p>}
  {loading?<p>Consultando receptor…</p>:!error&&!items.length?<p>Nenhuma falha registrada desde a ativação. Isso não garante ausência de erros.</p>:null}
  {items.map(item=>{const info=errorCodes[item.code as keyof typeof errorCodes];return <article className="monitor-incident" key={item.fingerprint}><div><b>{info?.[0]||'Falha registrada'}</b><span className={'badge '+(item.reviewed_at||['recovered','retry','test'].includes(item.code)?'paid':'late')}>{item.reviewed_at?'Revisado':item.code==='recovered'?'Recuperado':item.code==='retry'?'Tentativa':item.code==='test'?'Teste':'A revisar'}</span></div><p>{info?.[1]}</p><small>Código: {item.fingerprint} · {item.occurrences} registros</small><small>Primeiro: {date(item.first_seen)} · Último: {date(item.last_seen)}</small>{!item.reviewed_at&&<button disabled={busy} onClick={()=>review(item)}>Marcar como revisado</button>}</article>})}
 </div></section>;
}
