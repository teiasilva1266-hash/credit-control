'use client';
import {useEffect,useRef,useState} from 'react';
import {Download,Monitor,Smartphone,X,CheckCircle} from 'lucide-react';
type InstallEvent=Event&{prompt:()=>Promise<void>;userChoice:Promise<{outcome:'accepted'|'dismissed'}>};
export default function InstallApp(){
 const [prompt,setPrompt]=useState<InstallEvent|null>(null),[open,setOpen]=useState(false),[installed,setInstalled]=useState(false),[waiting,setWaiting]=useState(false),[message,setMessage]=useState('');
 const dialog=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLButtonElement>(null);
 useEffect(()=>{
  const display=window.matchMedia('(display-mode: standalone)');
  const detect=()=>setInstalled(display.matches||(navigator as Navigator&{standalone?:boolean}).standalone===true);
  const ready=(e:Event)=>{e.preventDefault();setPrompt(e as InstallEvent)};
  const done=()=>{setInstalled(true);setPrompt(null);setMessage('Instalação concluída neste aparelho.')};
  detect();window.addEventListener('beforeinstallprompt',ready);window.addEventListener('appinstalled',done);display.addEventListener('change',detect);
  if('serviceWorker'in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
  return()=>{window.removeEventListener('beforeinstallprompt',ready);window.removeEventListener('appinstalled',done);display.removeEventListener('change',detect)};
 },[]);
 useEffect(()=>{if(open&&!dialog.current?.open)dialog.current?.showModal();else if(!open&&dialog.current?.open)dialog.current.close()},[open]);
 async function install(){
  if(!prompt)return;
  setWaiting(true);setMessage('');
  try{await prompt.prompt();const choice=await prompt.userChoice;setMessage(choice.outcome==='accepted'?'Pedido aceito. Aguarde o navegador concluir a instalação.':'Instalação cancelada. Você pode continuar usando pelo navegador.');}
  catch{setMessage('O navegador não abriu a instalação. Use as instruções abaixo.');}
  finally{setPrompt(null);setWaiting(false)}
 }
 return <><button ref={trigger} onClick={()=>setOpen(true)}><Download size={14}/>{installed?'Aplicativo instalado':'Instalar aplicativo'}</button>
 <dialog className="install-dialog" ref={dialog} aria-labelledby="install-title" onCancel={()=>setOpen(false)} onClose={()=>{setOpen(false);trigger.current?.focus()}}><div className="dialog-title"><h2 id="install-title">Credit Control no PC e celular</h2><button autoFocus aria-label="Fechar instalação" onClick={()=>setOpen(false)}><X size={20}/></button></div>
 <p>Adicione o aplicativo à área de trabalho ou à tela inicial para abrir com um toque.</p>
 {installed?<div className="install-status"><CheckCircle size={18}/>O aplicativo já está instalado ou aberto como app neste aparelho.</div>:prompt?<button className="primary" disabled={waiting} onClick={install}><Download size={17}/>{waiting?'Aguardando navegador…':'Instalar neste aparelho'}</button>:<p className="install-note">Se não aparecer a instalação automática, use o menu do navegador conforme as instruções abaixo. Abra o site diretamente no Chrome, Edge ou Safari, fora de aplicativos de mensagens.</p>}
 {message&&<p role="status" className="install-note">{message}</p>}
 <section><h3><Monitor size={18}/>PC · Chrome ou Edge</h3><p>No Chrome, procure o ícone de instalar na barra de endereço ou abra o menu ⋮ → Transmitir, salvar e compartilhar → Instalar página como app. No Edge, use o menu ⋯ → Aplicativos → Instalar este site como aplicativo. O nome da opção pode variar.</p></section>
 <section><h3><Smartphone size={18}/>Android · Chrome</h3><p>Abra este site no Chrome. Toque no menu ⋮ → Adicionar à tela inicial → Instalar. Se o navegador oferecer apenas um atalho, ele também permite abrir o sistema pela tela inicial.</p></section>
 <section><h3><Smartphone size={18}/>iPhone ou iPad · Safari</h3><p>Abra este site no Safari. Toque em Compartilhar → Adicionar à Tela de Início. Se aparecer “Abrir como App da Web”, deixe ativado e toque em Adicionar.</p></section>
 <div className="install-sync"><b>Mesma conta, mesmos dados</b><p>Entre com a mesma conta do ChatGPT em todos os aparelhos. Após salvar no PC, abra ou atualize o aplicativo no celular para carregar os registros. O PC pode estar desligado. É necessário acesso à internet para consultar e salvar.</p></div>
 <a href="https://credit-control.aptfinch8.chatgpt.site" target="_blank" rel="noopener noreferrer">Abrir o Credit Control em uma nova aba</a>
 </dialog></>;
}
