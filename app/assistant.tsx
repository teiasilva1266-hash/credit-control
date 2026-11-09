'use client';
import {memo,useEffect,useRef,useState} from 'react';
import {ArrowUpRight,ArrowUp,Sparkles,Wallet,CalendarDays,Users,BookOpen,RotateCcw,ShieldCheck} from 'lucide-react';
import {systemReply,AssistantReply} from '../lib/system-assistant';
import {today} from '../lib/credit';
const suggestions=[{icon:Wallet,title:'Minha carteira',detail:'Saldo e recebimentos',question:'Resumo financeiro'},{icon:CalendarDays,title:'Quem está em atraso?',detail:'Parcelas que precisam de atenção',question:'Parcelas em atraso'},{icon:Users,title:'Vencimentos de hoje',detail:'Organize seus recebimentos',question:'O que vence hoje?'},{icon:BookOpen,title:'Como registrar um pagamento?',detail:'Um passo de cada vez',question:'Como registrar um pagamento?'}];
function Assistant({data,onNavigate}:{data:any;onNavigate:(view:string)=>void}){
 const [input,setInput]=useState(''),[clientId,setClientId]=useState(''),[messages,setMessages]=useState<{question:string;reply:AssistantReply}[]>([]);
 const end=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(messages.length)end.current?.scrollIntoView({behavior:'smooth',block:'nearest'})},[messages]);
 function ask(question:string){if(!question.trim())return;setMessages(previous=>[...previous,{question:question.trim(),reply:systemReply(question,data,clientId,today())}].slice(-20));setInput('')}
 return <section className="cc-assistant">
  <header className="cc-assistant-top"><div className="cc-assistant-mark"><Sparkles size={22}/></div><div><b>Assistente Credit Control</b><span>Seu sistema, mais fácil de entender</span></div><span className="cc-assistant-ready"><i/>Pronto para ajudar</span></header>
  <div className="cc-assistant-scope"><label htmlFor="assistant-client">Consultar<select id="assistant-client" value={clientId} onChange={e=>{setClientId(e.target.value);setMessages([])}}><option value="">Toda a minha carteira</option>{data.clients.filter((c:any)=>!c.deleted).map((c:any)=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><button onClick={()=>{setMessages([]);setInput('')}} disabled={!messages.length} title="Limpar conversa"><RotateCcw size={15}/>Nova consulta</button></div>
  <div className="cc-assistant-conversation" aria-label="Consultas ao assistente" role="log" aria-live="polite">
   {!messages.length?<div className="cc-assistant-welcome"><span className="cc-assistant-eyebrow">SEU APOIO NO DIA A DIA</span><h2>O que vamos organizar hoje?</h2><p>Consulte sua carteira ou encontre o próximo passo.<br/>Tudo aqui, dentro do Credit Control.</p><div className="cc-assistant-cards">{suggestions.map(({icon:Icon,title,detail,question})=><button key={title} onClick={()=>ask(question)}><span className="cc-assistant-card-icon"><Icon size={21}/></span><strong>{title}</strong><small>{detail}</small><ArrowUpRight className="cc-assistant-card-arrow" size={17}/></button>)}</div></div>:messages.map((m,i)=><div key={i} className="cc-assistant-turn"><div className="cc-assistant-question">{m.question}</div><article className="cc-assistant-answer"><span className="cc-assistant-answer-label"><Sparkles size={15}/>CREDIT CONTROL</span><h3>{m.reply.title}</h3><p>{m.reply.body}</p><button onClick={()=>onNavigate(m.reply.destination)}>Abrir {m.reply.destination}<ArrowUpRight size={15}/></button></article></div>)}<div ref={end}/>
  </div>
  <div className="cc-assistant-bottom"><div className="cc-assistant-chips">{['Juros recebidos neste mês','Como gerar um relatório?','Mensagem de cobrança','Como usar os backups?'].map(q=><button key={q} onClick={()=>ask(q)}>{q}</button>)}</div><form onSubmit={e=>{e.preventDefault();ask(input)}}><label className="sr-only" htmlFor="assistant-question">Sua pergunta sobre o sistema</label><input id="assistant-question" value={input} maxLength={500} onChange={e=>setInput(e.target.value)} placeholder="Pergunte sobre clientes, pagamentos ou seu saldo…"/><button type="submit" disabled={!input.trim()} aria-label="Enviar pergunta"><ArrowUp size={21}/></button></form><p><ShieldCheck size={13}/>Consultas e orientações programadas. Dados permanecem no sistema. Nenhum registro é alterado.</p></div>
 </section>;
}
export default memo(Assistant);
