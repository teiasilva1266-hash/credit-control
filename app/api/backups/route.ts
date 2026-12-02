import {env} from 'cloudflare:workers';
import {getChatGPTUser} from '../../chatgpt-auth';
import {listBackups,readBackup,restoreAccount,snapshotAccount} from '../../../lib/backups';
import {wasTransferredOut} from '../../../lib/account-transfer-access';

const json=(value:any,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
export async function GET(req:Request){
 try{
  const user=await getChatGPTUser();if(!user)return json({error:'Acesso não autorizado'},401);
  if(await wasTransferredOut(env.DB!,user.userId))return json({error:'Esta conta transferiu seus dados. Entre na conta de destino para continuar.'},409);
  const row:any=await env.DB!.prepare('SELECT data,version,backup_owner FROM credit_accounts WHERE owner=?').bind(user.userId).first();
  const backupOwner=row?.backup_owner||user.userId;
  const url=new URL(req.url),download=url.searchParams.get('download');
  if(download){
   const backup=await readBackup((env.BUCKET ?? env.DB),backupOwner,download);
   return new Response(JSON.stringify(backup.data,null,2),{headers:{'Content-Type':'application/json','Cache-Control':'no-store','Content-Disposition':'attachment; filename="credit-control-backup-v'+backup.version+'.json"'}});
  }
  let warning=env.BUCKET?'':'As cópias atuais estão no mesmo banco D1. Elas têm integridade verificada, mas não são uma cópia independente contra perda do banco.';const independentStorage=!!env.BUCKET;let backupStatus:any={state:row?'pending':'empty',independent:independentStorage};
  try{if(row){const copy=await snapshotAccount((env.BUCKET ?? env.DB),backupOwner,row,'verificação do backup');backupStatus={state:'verified',...copy,independent:independentStorage};}}
  catch{warning='A cópia do estado atual está pendente. Tente Criar cópia agora.';}
  const result=await listBackups((env.BUCKET ?? env.DB),backupOwner,url.searchParams.get('cursor')||undefined);
  if(backupStatus.state==='pending'){const latest=result.items.find(b=>b.valid);if(latest)backupStatus={state:'pending',created:latest.created,version:latest.version};}
  return json({...result,backupStatus,currentVersion:row?.version||0,hasAccount:!!row,warning,storage:independentStorage?'R2':'D1',independentStorage});
 }catch(e:any){return json({error:e.status?e.message:'Não foi possível consultar os backups.'},e.status||503)}
}
export async function POST(req:Request){
 try{
  const user=await getChatGPTUser();if(!user)return json({error:'Acesso não autorizado'},401);
  if(req.headers.get('origin')!==new URL(req.url).origin)return json({error:'Origem inválida'},403);
  let body:any;try{body=await req.json()}catch{return json({error:'Solicitação inválida.'},400)}
  if(!body||typeof body!=='object'||Array.isArray(body))return json({error:'Solicitação inválida.'},400);
  if(await wasTransferredOut(env.DB!,user.userId))return json({error:'Esta conta transferiu seus dados. Entre na conta de destino para continuar.'},409);
  const row:any=await env.DB!.prepare('SELECT data,version,backup_owner FROM credit_accounts WHERE owner=?').bind(user.userId).first();
  const backupOwner=row?.backup_owner||user.userId;
  if(body.action==='create'){
   if(!row)return json({error:'Ainda não há dados cadastrados para copiar.'},400);
   return json(await snapshotAccount((env.BUCKET ?? env.DB),backupOwner,row,'cópia manual'));
  }
  if(body.action==='restore'){
   if(body.confirmation!=='RESTAURAR')return json({error:'Confirme a restauração digitando RESTAURAR.'},400);
   return json(await restoreAccount(env.DB!,(env.BUCKET ?? env.DB),user.userId,String(body.id||''),body.version,backupOwner));
  }
  return json({error:'Operação inválida.'},400);
 }catch(e:any){return json({error:e.status?e.message:'Não foi possível concluir a operação de backup.'},e.status||503)}
}
