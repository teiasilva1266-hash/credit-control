import {env} from 'cloudflare:workers';
import {getChatGPTUser} from '../../chatgpt-auth';
import {apply} from '../../../lib/credit';
import {actionWasSaved} from '../../../lib/api-client';
import {enrichActivity} from '../../../lib/activity';
import {listBackups,snapshotAccount} from '../../../lib/backups';
import {wasTransferredOut} from '../../../lib/account-transfer-access';

const json=(value:any,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
export async function GET(){
 try{
  const user=await getChatGPTUser();if(!user)return json({error:'Acesso não autorizado'},401);
  if(await wasTransferredOut(env.DB!,user.userId))return json({error:'Esta conta transferiu seus dados. Entre na conta de destino para continuar.'},409);
  const row:any=await env.DB!.prepare('SELECT data,version,backup_owner FROM credit_accounts WHERE owner=?').bind(user.userId).first();
  const backupOwner=row?.backup_owner||user.userId;
  let backupWarning='',backupStatus:any={state:row?'pending':'empty'};
  try{
   if(row){const copy=await snapshotAccount((env.BUCKET ?? env.DB),backupOwner,row,'abertura do sistema');backupStatus={state:'verified',...copy};}
   else if((await listBackups((env.BUCKET ?? env.DB),backupOwner)).items.length)backupWarning='Não há dados ativos, mas existem backups guardados. Abra Backups para recuperar sua conta.';
  }catch{
   backupWarning='Não foi possível confirmar o backup automático. Abra Backups para verificar.';
   try{const latest=(await listBackups((env.BUCKET ?? env.DB),backupOwner)).items.find(b=>b.valid);if(latest)backupStatus={state:'pending',created:latest.created,version:latest.version};}catch{}
  }
  try{return json({data:row?JSON.parse(row.data):{clients:[],loans:[],payments:[]},version:row?.version||0,backupWarning,backupStatus})}
  catch{return json({error:'Não foi possível ler os dados. Abra a aba Backups para restaurar uma cópia.'},500)}
 }catch{return json({error:'Não foi possível carregar os dados. Tente novamente em alguns instantes.'},503)}
}
export async function POST(req:Request){
 let validating=false;
 try{
  const user=await getChatGPTUser();if(!user)return json({error:'Acesso não autorizado'},401);
  if(req.headers.get('origin')!==new URL(req.url).origin)return json({error:'Origem inválida'},403);
  if(await wasTransferredOut(env.DB!,user.userId))return json({error:'Esta conta transferiu seus dados. Entre na conta de destino para continuar.'},409);
  let a:any;try{a=await req.json()}catch{return json({error:'Solicitação inválida.'},400)}
  if(!a||typeof a!=='object'||Array.isArray(a))return json({error:'Solicitação inválida.'},400);
  if(a.type==='importFinancial'&&(a.targetName!==user.displayName||a.payload?.targetName!==user.displayName))return json({error:'A conta conectada não corresponde ao destino da migração.'},400);
  let row:any=await env.DB!.prepare('SELECT data,version,backup_owner FROM credit_accounts WHERE owner=?').bind(user.userId).first();
  if(!row){
   if((await listBackups((env.BUCKET ?? env.DB),user.userId)).items.length)return json({error:'Existem backups de uma conta sem dados ativos. Restaure uma cópia na aba Backups antes de cadastrar novos registros.'},409);
   await env.DB!.prepare('INSERT OR IGNORE INTO credit_accounts(owner,data,version,backup_owner) VALUES(?,?,0,?)').bind(user.userId,JSON.stringify({clients:[],loans:[],payments:[]}),user.userId).run();
   row=await env.DB!.prepare('SELECT data,version,backup_owner FROM credit_accounts WHERE owner=?').bind(user.userId).first();
  }
  if(actionWasSaved(JSON.parse(row.data),a))return GET();
  if(row.version!==a.version)return json({error:'Dados alterados em outra janela. Atualize e tente novamente.'},409);
  const before=JSON.parse(row.data);validating=true;const data=enrichActivity(before,apply(JSON.parse(row.data),a),a,user.userId),raw=JSON.stringify(data);validating=false;
  const backupOwner=row.backup_owner||user.userId;
  let previousCopy:any;try{previousCopy=await snapshotAccount((env.BUCKET ?? env.DB),backupOwner,row,'antes de alteração')}catch{return json({error:'Não foi possível guardar a cópia de segurança. A alteração não foi salva. Tente novamente.'},503);}
  const result=await env.DB!.prepare('UPDATE credit_accounts SET data=?,version=version+1 WHERE owner=? AND version=?').bind(raw,user.userId,row.version).run();
  if(!result.meta.changes){
   const latest:any=await env.DB!.prepare('SELECT data,version FROM credit_accounts WHERE owner=?').bind(user.userId).first();
   if(latest&&actionWasSaved(JSON.parse(latest.data),a))return GET();
   return json({error:'Atualize os dados e tente novamente.'},409);
  }
  let backupWarning='',backupStatus:any={...previousCopy,state:'pending'};
  try{const copy=await snapshotAccount((env.BUCKET ?? env.DB),backupOwner,{data:raw,version:row.version+1},'após alteração');backupStatus={state:'verified',...copy};}
  catch{backupWarning='Registro salvo. A cópia anterior está guardada, mas o backup mais recente está pendente. Abra Backups para tentar novamente.';}
  return json({data,version:row.version+1,backupWarning,backupStatus});
 }catch(e:any){return validating?json({error:e.message||'Verifique os dados informados.'},400):json({error:'Não foi possível confirmar a operação. Atualize os dados antes de tentar novamente.'},503)}
}
