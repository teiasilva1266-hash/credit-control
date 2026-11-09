export type AccountRow={data:string;version:number};
const FORMAT='credit-control-backup-v1';
export class BackupError extends Error {constructor(message:string,public status=503){super(message)}}
const prefix=(owner:string)=>'credit-backups/'+encodeURIComponent(owner)+'/';
const validId=(id:string)=>/^\d{16}-[a-f0-9]{64}\.json$/.test(id);
const hash=async(raw:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw)))).map(b=>b.toString(16).padStart(2,'0')).join('');
function requireBucket(bucket:R2Bucket|undefined):R2Bucket{if(!bucket)throw new BackupError('Armazenamento de backups indisponível. Nenhuma alteração foi feita.');return bucket;}
function parseData(raw:string){const data=JSON.parse(raw);if(!data||!['clients','loans','payments'].every(k=>Array.isArray(data[k]))||(data.agreements!==undefined&&!Array.isArray(data.agreements)))throw new BackupError('Esta cópia não contém dados válidos do Credit Control.',400);return data;}
export async function snapshotAccount(bucket:R2Bucket|undefined,owner:string,row:AccountRow,reason:string){
 const storage=requireBucket(bucket);if(!Number.isSafeInteger(row.version)||row.version<0)throw new BackupError('Versão inválida para backup.');
 const checksum=await hash(row.data),id=String(Number.MAX_SAFE_INTEGER-row.version).padStart(16,'0')+'-'+checksum+'.json',key=prefix(owner)+id;
 const existing=await storage.head(key);if(existing)return {id,created:existing.customMetadata?.created||existing.uploaded.toISOString(),version:row.version};
 const created=new Date().toISOString();let data:any={},valid=true;try{data=parseData(row.data)}catch{valid=false;}
 const metadata={created,version:String(row.version),reason,checksum,valid:String(valid),clients:String(data.clients?.length||0),loans:String(data.loans?.length||0),agreements:String(data.agreements?.length||0),payments:String(data.payments?.length||0)};
 const payload=JSON.stringify({format:FORMAT,owner,version:row.version,created,reason,checksum,raw:row.data});
 await storage.put(key,payload,{onlyIf:new Headers({'If-None-Match':'*'}),httpMetadata:{contentType:'application/json',cacheControl:'no-store'},customMetadata:metadata});
 // A competing request can save the identical immutable snapshot first.
 const verified=await storage.head(key);if(!verified||verified.customMetadata?.checksum!==checksum)throw new BackupError('Não foi possível confirmar a gravação do backup.');
 return {id,created:verified.customMetadata?.created||created,version:row.version};
}
export async function listBackups(bucket:R2Bucket|undefined,owner:string,cursor?:string){
 const options:R2ListOptions & {include:string[]}={prefix:prefix(owner),limit:50,cursor,include:['customMetadata']};
 const result=await requireBucket(bucket).list(options);
 return {items:result.objects.map(o=>{const m=o.customMetadata||{};return {id:o.key.slice(prefix(owner).length),created:m.created||o.uploaded.toISOString(),version:Number(m.version||0),reason:m.reason||'automático',valid:m.valid!=='false',size:o.size,counts:{clients:Number(m.clients||0),loans:Number(m.loans||0),agreements:Number(m.agreements||0),payments:Number(m.payments||0)}};}),cursor:result.truncated?result.cursor:null};
}
export async function readBackup(bucket:R2Bucket|undefined,owner:string,id:string){
 if(!validId(id))throw new BackupError('Identificação de backup inválida.',400);
 const object=await requireBucket(bucket).get(prefix(owner)+id);if(!object)throw new BackupError('Backup não encontrado nesta conta.',404);
 let payload:any;try{payload=JSON.parse(await object.text())}catch{throw new BackupError('Não foi possível ler esta cópia.',400)}
 if(payload.format!==FORMAT||payload.owner!==owner||typeof payload.raw!=='string'||!Number.isSafeInteger(payload.version))throw new BackupError('Backup inválido para esta conta.',400);
 const checksum=await hash(payload.raw);if(checksum!==payload.checksum||checksum!==object.customMetadata?.checksum||id!==String(Number.MAX_SAFE_INTEGER-payload.version).padStart(16,'0')+'-'+checksum+'.json')throw new BackupError('A verificação de integridade do backup falhou.',400);
 return {...payload,data:parseData(payload.raw)};
}
export async function restoreAccount(db:D1Database,bucket:R2Bucket|undefined,owner:string,id:string,expectedVersion:number){
 const backup=await readBackup(bucket,owner,id);
 const row=await db.prepare('SELECT data,version FROM credit_accounts WHERE owner=?').bind(owner).first<AccountRow>();
 if(!Number.isSafeInteger(expectedVersion)||(row?.version||0)!==expectedVersion)throw new BackupError('Os dados mudaram em outra janela. Atualize os backups e confira novamente.',409);
 if(row)await snapshotAccount(bucket,owner,row,'antes de restaurar');
 const latest=await listBackups(bucket,owner);
 const nextVersion=Math.max(row?.version||0,backup.version,...latest.items.map(b=>b.version))+1;
 if(!Number.isSafeInteger(nextVersion))throw new BackupError('Limite de versões atingido.');
 const data=backup.data;let currentAudit:any[]=[];try{currentAudit=JSON.parse(row?.data||'{}').audit||[]}catch{};const auditById=new Map([...(data.audit||[]),...currentAudit].map((event:any)=>[event.id,event]));data.audit=[...auditById.values()].sort((a:any,b:any)=>String(a.date).localeCompare(String(b.date)));data.agreements??=[];data.audit.push({id:crypto.randomUUID(),type:'restore',date:new Date().toISOString(),backupId:id,backupVersion:backup.version});
 const raw=JSON.stringify(data);
 const result=row?await db.prepare('UPDATE credit_accounts SET data=?,version=? WHERE owner=? AND version=?').bind(raw,nextVersion,owner,row.version).run():await db.prepare('INSERT OR IGNORE INTO credit_accounts(owner,data,version) VALUES(?,?,?)').bind(owner,raw,nextVersion).run();
 if(!result.meta.changes)throw new BackupError('Outra janela alterou os dados. A restauração não foi aplicada.',409);
 let warning='';try{await snapshotAccount(bucket,owner,{data:raw,version:nextVersion},'restauração concluída')}catch{warning='Restauração concluída. A cópia anterior está guardada, mas a nova cópia está pendente. Abra Backups para tentar novamente.';}
 return {data,version:nextVersion,backupWarning:warning};
}
