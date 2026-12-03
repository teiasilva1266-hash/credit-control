import {getRenderDatabase} from '../../../lib/render-storage';
import {getChatGPTUser} from '../../chatgpt-auth';
import {cleanIncident,listIncidents,recordIncident,reviewIncident} from '../../../lib/error-monitor';
export const runtime = 'nodejs';
const json=(value:any,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
export async function GET(){
 const DB=getRenderDatabase();
 const user=await getChatGPTUser();if(!user)return json({error:'Acesso não autorizado'},401);
 try{return json({items:await listIncidents(DB,user.userId)});}catch{return json({error:'O histórico de erros está indisponível. Tente novamente.'},503);}
}
export async function POST(req:Request){
 const DB=getRenderDatabase();
 const user=await getChatGPTUser();if(!user)return json({error:'Acesso não autorizado'},401);
 if(req.headers.get('origin')!==new URL(req.url).origin)return json({error:'Origem inválida'},403);
 const raw=await req.text();if(raw.length>1024)return json({error:'Registro muito grande'},413);
 let body:any;try{body=JSON.parse(raw);}catch{return json({error:'Registro inválido'},400);}
 if(!body||typeof body!=='object')return json({error:'Registro inválido'},400);
 try{
  if(body.action==='review'){
   if(typeof body.key!=='string'||body.key.length>80||typeof body.lastSeen!=='string'||body.lastSeen.length>30)return json({error:'Registro inválido'},400);
   const changed=await reviewIncident(DB,user.userId,body.key,body.lastSeen);
   return changed?json({ok:true}):json({error:'O registro mudou. Atualize a lista.'},409);
  }
  const event=cleanIncident(body);if(!event)return json({error:'Registro inválido'},400);
  return json({ok:true,key:await recordIncident(DB,user.userId,event)});
 }catch{return json({error:'Não foi possível guardar o registro de erro.'},503);}
}
