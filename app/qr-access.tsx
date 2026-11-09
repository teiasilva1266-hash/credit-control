'use client';
import {useEffect,useRef,useState} from 'react';
import {QrCode,X} from 'lucide-react';
const address='https://credit-control.aptfinch8.chatgpt.site';
export default function QRAccess(){
 const [open,setOpen]=useState(false),[message,setMessage]=useState('');
 const dialog=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLButtonElement>(null);
 useEffect(()=>{if(open&&!dialog.current?.open)dialog.current?.showModal();else if(!open&&dialog.current?.open)dialog.current.close();},[open]);
 async function copy(){try{await navigator.clipboard.writeText(address);setMessage('Link copiado.');}catch{setMessage('Não foi possível copiar. Use o link abaixo para abrir o aplicativo.');}}
 return <><button ref={trigger} onClick={()=>{setMessage('');setOpen(true)}}><QrCode size={15}/>Abrir no celular</button>
 <dialog ref={dialog} className="install-dialog qr-access" aria-labelledby="qr-title" onCancel={()=>setOpen(false)} onClose={()=>{setOpen(false);trigger.current?.focus()}}>
  <div className="dialog-title"><h2 id="qr-title">Credit Control no celular</h2><button autoFocus aria-label="Fechar QR Code" onClick={()=>setOpen(false)}><X size={20}/></button></div>
  <p>Abra a câmera do celular, aponte para o QR Code e toque no link que aparecer.</p>
  <img src="/access-qr.png" width="370" height="370" alt="QR Code para abrir o Credit Control"/>
  <div className="install-sync"><b>Entre com a mesma conta do ChatGPT</b><p>Assim você acessa os mesmos clientes, empréstimos e pagamentos. Abra ou atualize a página para carregar os registros mais recentes.</p></div>
  <p>Para colocar um ícone na tela inicial, abra o app no celular e toque em <b>Instalar aplicativo</b>, no rodapé.</p>
  <a className="qr-address" href={address} target="_blank" rel="noopener noreferrer">{address}</a>
  <div className="toolbar"><button onClick={copy}>Copiar link</button><a href="/access-qr.png" download="Credit-Control-QR.png">Baixar QR Code</a></div>
  {message&&<p role="status">{message}</p>}
 </dialog></>;
}
