import {getChatGPTUser} from '../../chatgpt-auth';
const json=(value:any,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
export async function GET(req:Request){
 const user=await getChatGPTUser();if(!user)return json({error:'Entre na sua conta para consultar o CEP.'},401);
 const cep=new URL(req.url).searchParams.get('cep')||'';
 if(!/^\d{8}$/.test(cep))return json({error:'Informe um CEP com 8 dígitos.'},400);
 try{
  const response=await fetch(`https://viacep.com.br/ws/${cep}/json/`,{signal:AbortSignal.timeout(8000),headers:{Accept:'application/json'}});
  if(!response.ok)throw Error('Serviço indisponível');
  const data:any=await response.json();
  if(data.erro)return json({error:'CEP não encontrado. Confira os números ou preencha o endereço manualmente.'},404);
  if(String(data.cep||'').replace(/\D/g,'')!==cep||typeof data.localidade!=='string'||!data.localidade||! /^[A-Z]{2}$/.test(data.uf||''))throw Error('Resposta inválida');
  const text=(v:any)=>typeof v==='string'?v.trim().slice(0,150):'';
  return json({cep,street:text(data.logradouro),district:text(data.bairro),city:text(data.localidade),state:text(data.uf)});
 }catch{return json({error:'Não foi possível consultar o CEP agora. Tente novamente ou preencha o endereço manualmente.'},503)}
}
