import {getRenderDatabase,getRenderBackupBucket} from '../../../lib/render-storage';
import {getChatGPTUser} from '../../chatgpt-auth';
import {listBackups,readBackup,restoreAccount,snapshotAccount} from '../../../lib/backups';
export const runtime = 'nodejs';
const json=(value:any,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
export async function GET(req:Request){
 const DB=getRenderDatabase(), BUCKET=getRenderBackupBucket();
 try{
 const user=await getChatGPTUser();if(!user)return json({error:'Acesso não autorizado'},401);
 const url=new URL(req.url),download=url.searchParams.get('download');if(download){const backup=await readBackup(BUCKET,user.userId,download);return new Response(JSON.stringify(backup.data,null,2),{headers:{'Content-Type':'application/json','Cache-Control':'no-store','Content-Disposition':`attachment; filename="credit-control-backup-v${backup.version}.json"`}});}
 const row:any=await DB.prepare('SELECT data,version FROM credit_accounts WHERE owner=?').bind(user.userId).first();let warning='',backupStatus:any={state:row?'pending':'empty'};
 try{if(row){const copy=await snapshotAccount(BUCKET,user.userId,row,'verificação do backup');backupStatus={state:'verified',...copy};}}catch{warning='A cópia do estado atual está pendente. Tente Criar cópia agora.';}
 const result=await listBackups(BUCKET,user.userId,url.searchParams.get('cursor')||undefined);
 if(backupStatus.state==='pending'){const latest=result.items.find(b=>b.valid);if(latest)backupStatus={state:'pending',created:latest.created,version:latest.version};}
 return json({...result,backupStatus,currentVersion:row?.version||0,hasAccount:!!row,warning});
 }catch(e:any){return json({error:e.message||'Não foi possível consultar os backups.'},e.status||503)}
}
export async function POST(req:Request){
 const DB=getRenderDatabase(), BUCKET=getRenderBackupBucket();
 try{
 const user=await getChatGPTUser();if(!user)return json({error:'Acesso não autorizado'},401);
 if(req.headers.get('origin')!==new URL(req.url).origin)return json({error:'Origem inválida'},403);
 let body:any;try{body=await req.json()}catch{return json({error:'Solicitação inválida'},400)}if(!body||typeof body!=='object'||Array.isArray(body))return json({error:'Solicitação inválida'},400);if(body.action==='create'){const row:any=await DB.prepare('SELECT data,version FROM credit_accounts WHERE owner=?').bind(user.userId).first();if(!row)return json({error:'Ainda não há dados cadastrados para copiar.'},400);return json(await snapshotAccount(BUCKET,user.userId,row,'cópia manual'));}
 if(body.action==='restore'){if(body.confirmation!=='RESTAURAR')return json({error:'Confirme a restauração digitando RESTAURAR.'},400);return json(await restoreAccount(DB,BUCKET,user.userId,String(body.id||''),body.version));}
 return json({error:'Operação inválida.'},400);
 }catch(e:any){return json({error:e.message||'Não foi possível concluir a operação de backup.'},e.status||503)}
}
