import {env} from 'cloudflare:workers';
import {getChatGPTUser} from '../../chatgpt-auth';
import {listBackups,readBackup,restoreAccount,snapshotAccount} from '../../../lib/backups';
import {validateUploadedBackup} from '../../../lib/backup-upload.mjs';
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
  if(body.action==='restore-upload'){
   if(body.confirmation!=='RESTAURAR')return json({error:'Digite RESTAURAR para confirmar a recuperação do arquivo.'},400);
   if(!Number.isSafeInteger(body.version)||body.version!==(row?.version||0))return json({error:'Os dados mudaram em outra janela. Atualize os backups e selecione o arquivo novamente.'},409);
   let data:any;try{data=validateUploadedBackup(body.data);}catch(e:any){return json({error:e.message||'O arquivo não passou na validação.'},400);}
   const raw=JSON.stringify(data);
   if(raw.length>8_000_000)return json({error:'O backup excede o limite de 8 MB.'},413);
   if(row){
    try{await snapshotAccount((env.BUCKET ?? env.DB),backupOwner,row,'antes de restaurar arquivo enviado');}
    catch{return json({error:'Não foi possível guardar o estado atual. A restauração foi cancelada e nenhum dado foi alterado.'},503);}
   }
   const history=await listBackups((env.BUCKET ?? env.DB),backupOwner);
   const nextVersion=Math.max(row?.version||0,...history.items.map((item:any)=>item.version),0)+1;
   if(!Number.isSafeInteger(nextVersion))return json({error:'Limite de versões atingido.'},503);
   const priorAudit=(()=>{try{return JSON.parse(row?.data||'{}').audit||[]}catch{return []}})();
   const auditMap=new Map([...(data.audit||[]),...priorAudit].map((event:any)=>[event.id,event]));
   data.audit=[...auditMap.values()].sort((a:any,b:any)=>String(a.date).localeCompare(String(b.date)));
   data.audit.push({id:crypto.randomUUID(),type:'restore-upload',date:new Date().toISOString(),actor:user.userId,summary:'Restauração de backup JSON enviado pelo titular'});
   const restoredRaw=JSON.stringify(data);
   const saved=row
    ? await env.DB!.prepare('UPDATE credit_accounts SET data=?,version=? WHERE owner=? AND version=?').bind(restoredRaw,nextVersion,user.userId,row.version).run()
    : await env.DB!.prepare('INSERT OR IGNORE INTO credit_accounts(owner,data,version,backup_owner) VALUES(?,?,?,?)').bind(user.userId,restoredRaw,nextVersion,backupOwner).run();
   if(!saved.meta.changes)return json({error:'A conta foi alterada durante a restauração. Nenhum dado foi substituído; atualize e tente novamente.'},409);
   let backupWarning='';
   try{await snapshotAccount((env.BUCKET ?? env.DB),backupOwner,{data:restoredRaw,version:nextVersion},'arquivo enviado restaurado');}
   catch{backupWarning='Dados restaurados. A cópia anterior foi preservada, mas a nova cópia ficou pendente.';}
   return json({data,version:nextVersion,backupWarning});
  }
  return json({error:'Operação inválida.'},400);
 }catch(e:any){return json({error:e.status?e.message:'Não foi possível concluir a operação de backup.'},e.status||503)}
}
