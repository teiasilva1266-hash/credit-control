import {env} from 'cloudflare:workers';
import {getChatGPTUser} from '../../chatgpt-auth';
import {wasTransferredOut} from '../../../lib/account-transfer-access';
import {listBackups,snapshotAccount} from '../../../lib/backups';

const json=(value:any,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
const ttl=15*60*1000;
const digest=async(value:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))).map(v=>v.toString(16).padStart(2,'0')).join('');
const newCode=()=>Array.from(crypto.getRandomValues(new Uint8Array(32))).map(v=>v.toString(16).padStart(2,'0')).join('');
async function hasBackups(owner:string){
 const page=await listBackups((env.BUCKET ?? env.DB),owner);
 return page.items.length>0||!!page.cursor;
}
async function statusFor(userId:string){
 const now=Date.now();
 const active:any=await env.DB!.prepare("SELECT source_owner,target_owner,target_email,target_name,status,created_at,expires_at FROM credit_account_transfers WHERE (source_owner=? OR target_owner=?) AND status IN ('pending','accepted') AND expires_at>? ORDER BY created_at DESC LIMIT 1").bind(userId,userId,now).first();
 if(active){
  const isSource=active.source_owner===userId;
  const result:any={role:isSource?'source':'target',status:active.status,createdAt:active.created_at,expiresAt:active.expires_at};
  if(isSource&&active.target_email)result.destination={name:active.target_name,email:active.target_email};
  return result;
 }
 const done:any=await env.DB!.prepare("SELECT status,completed_at FROM credit_account_transfers WHERE (source_owner=? OR target_owner=?) AND status='completed' ORDER BY completed_at DESC LIMIT 1").bind(userId,userId).first();
 return done?{role:'history',status:'completed',completedAt:done.completed_at}:null;
}
export async function GET(){
 try{
  const user=await getChatGPTUser();if(!user)return json({error:'Acesso não autorizado.'},401);
  return json({transfer:await statusFor(user.userId),transferredOut:await wasTransferredOut(env.DB!,user.userId)});
 }catch{return json({error:'Não foi possível consultar a transferência.'},503)}
}
export async function POST(req:Request){
 try{
  const user=await getChatGPTUser();if(!user)return json({error:'Acesso não autorizado.'},401);
  if(req.headers.get('origin')!==new URL(req.url).origin)return json({error:'Origem inválida.'},403);
  let body:any;try{body=await req.json()}catch{return json({error:'Solicitação inválida.'},400)}
  if(!body||typeof body!=='object'||Array.isArray(body))return json({error:'Solicitação inválida.'},400);
  const now=Date.now();
  if(body.action==='start'){
   if(await wasTransferredOut(env.DB!,user.userId))return json({error:'Esta conta já transferiu os dados para outra conta.'},409);
   await env.DB!.prepare("UPDATE credit_account_transfers SET status='expired',token_hash=NULL WHERE status IN ('pending','accepted') AND expires_at<=?").bind(now).run();
   const existing=await env.DB!.prepare("SELECT id FROM credit_account_transfers WHERE source_owner=? AND status IN ('pending','accepted') AND expires_at>? LIMIT 1").bind(user.userId,now).first();
   if(existing)return json({error:'Já existe uma transferência em andamento para esta conta.'},409);
   const row:any=await env.DB!.prepare('SELECT data,version,backup_owner FROM credit_accounts WHERE owner=?').bind(user.userId).first();
   if(!row)return json({error:'Não há dados cadastrados nesta conta para transferir.'},409);
   const backupOwner=row.backup_owner||user.userId;
   await snapshotAccount((env.BUCKET ?? env.DB),backupOwner,row,'antes da transferência');
   const id=crypto.randomUUID(),code=newCode(),expiresAt=now+ttl;
   await env.DB!.prepare("INSERT INTO credit_account_transfers(id,source_owner,status,token_hash,created_at,expires_at) VALUES(?,?,'pending',?,?,?)").bind(id,user.userId,await digest(code),now,expiresAt).run();
   return json({code,expiresAt,message:'Guarde este código e informe à outra conta. Ele só pode ser usado uma vez.'},201);
  }
  if(body.action==='accept'){
   const code=typeof body.code==='string'?body.code.replace(/\s+/g,'').toLowerCase():'';
   if(!/^[a-f0-9]{64}$/.test(code))return json({error:'Código inválido.'},400);
   const transfer:any=await env.DB!.prepare("SELECT id,source_owner,expires_at FROM credit_account_transfers WHERE token_hash=? AND status='pending'").bind(await digest(code)).first();
   if(!transfer||transfer.expires_at<=now)return json({error:'Código expirado ou inválido. Peça um novo código ao titular atual.'},404);
   if(transfer.source_owner===user.userId)return json({error:'Use uma conta diferente da conta de origem.'},400);
   if(await wasTransferredOut(env.DB!,user.userId))return json({error:'Esta conta já transferiu seus dados anteriormente.'},409);
   const targetRow=await env.DB!.prepare('SELECT owner FROM credit_accounts WHERE owner=?').bind(user.userId).first();
   if(targetRow||await hasBackups(user.userId))return json({error:'A conta de destino já possui dados ou cópias. Nada foi alterado.'},409);
   const source:any=await env.DB!.prepare('SELECT data,version,backup_owner FROM credit_accounts WHERE owner=?').bind(transfer.source_owner).first();
   if(!source)return json({error:'A conta de origem não está mais disponível. Nada foi alterado.'},409);
   const sourceBackupOwner=source.backup_owner||transfer.source_owner;
   await snapshotAccount((env.BUCKET ?? env.DB),sourceBackupOwner,source,'confirmação da conta de destino');
   const result=await env.DB!.prepare("UPDATE credit_account_transfers SET target_owner=?,target_email=?,target_name=?,status='accepted',token_hash=NULL,expected_version=?,accepted_at=? WHERE id=? AND status='pending' AND expires_at>? AND EXISTS(SELECT 1 FROM credit_accounts WHERE owner=? AND version=?) AND NOT EXISTS(SELECT 1 FROM credit_accounts WHERE owner=?)").bind(user.userId,user.email,user.displayName,source.version,now,transfer.id,now,transfer.source_owner,source.version,user.userId).run();
   if(!result.meta.changes)return json({error:'A conta mudou durante a confirmação. Peça um novo código e tente novamente.'},409);
   return json({status:'accepted',message:'Conta de destino confirmada. O titular atual precisa finalizar a transferência.'});
  }
  if(body.action==='complete'){
   const transfer:any=await env.DB!.prepare("SELECT id,target_owner,expected_version,expires_at FROM credit_account_transfers WHERE source_owner=? AND status='accepted' AND expires_at>? ORDER BY created_at DESC LIMIT 1").bind(user.userId,now).first();
   if(!transfer)return json({error:'Não há transferência confirmada pela conta de destino.'},409);
   const source:any=await env.DB!.prepare('SELECT data,version,backup_owner FROM credit_accounts WHERE owner=?').bind(user.userId).first();
   if(!source||source.version!==transfer.expected_version)return json({error:'Os dados mudaram após a confirmação. Cancele e inicie uma nova transferência.'},409);
   if(source.version>=Number.MAX_SAFE_INTEGER)return json({error:'A versão dos dados não permite uma transferência segura.'},409);
   const targetRow=await env.DB!.prepare('SELECT owner FROM credit_accounts WHERE owner=?').bind(transfer.target_owner).first();
   if(targetRow||await hasBackups(transfer.target_owner))return json({error:'A conta de destino agora contém dados ou cópias. Nada foi transferido.'},409);
   const backupOwner=source.backup_owner||user.userId;
   await snapshotAccount((env.BUCKET ?? env.DB),backupOwner,source,'imediatamente antes da transferência');
   const results=await env.DB!.batch([
    env.DB!.prepare("UPDATE credit_accounts SET owner=?,backup_owner=?,transfer_id=?,version=version+1 WHERE owner=? AND version=? AND NOT EXISTS(SELECT 1 FROM credit_accounts WHERE owner=?) AND EXISTS(SELECT 1 FROM credit_account_transfers WHERE id=? AND status='accepted' AND source_owner=? AND target_owner=? AND expected_version=? AND expires_at>?)").bind(transfer.target_owner,backupOwner,transfer.id,user.userId,transfer.expected_version,transfer.target_owner,transfer.id,user.userId,transfer.target_owner,transfer.expected_version,now),
    env.DB!.prepare("UPDATE credit_account_transfers SET status='completed',completed_at=? WHERE id=? AND status='accepted' AND source_owner=? AND target_owner=? AND EXISTS(SELECT 1 FROM credit_accounts WHERE owner=? AND transfer_id=?)").bind(now,transfer.id,user.userId,transfer.target_owner,transfer.target_owner,transfer.id)
   ]);
   if(results[0]?.meta?.changes!==1||results[1]?.meta?.changes!==1)return json({error:'A transferência não foi concluída porque os dados mudaram. Nada foi sobrescrito.'},409);
   return json({status:'completed',message:'Transferência concluída. Os dados agora pertencem à conta de destino.'});
  }
  if(body.action==='cancel'){
   const result=await env.DB!.prepare("UPDATE credit_account_transfers SET status='cancelled',token_hash=NULL WHERE source_owner=? AND status IN ('pending','accepted') AND expires_at>?").bind(user.userId,now).run();
   if(!result.meta.changes)return json({error:'Não há transferência ativa para cancelar.'},404);
   return json({status:'cancelled'});
  }
  return json({error:'Ação inválida.'},400);
 }catch{return json({error:'Não foi possível concluir a solicitação.'},503)}
}
