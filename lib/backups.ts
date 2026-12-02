export type AccountRow={data:string;version:number};
type Store=R2Bucket|D1Database|undefined;
const FORMAT='credit-control-backup-v1';
export class BackupError extends Error {constructor(message:string,public status=503){super(message)}}
const prefix=(owner:string)=>'credit-backups/'+encodeURIComponent(owner)+'/';
const validId=(id:string)=>/^\d{16}-[a-f0-9]{64}\.json$/.test(id);
const hash=async(raw:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw)))).map(b=>b.toString(16).padStart(2,'0')).join('');
function requireStore(store:Store):R2Bucket|D1Database{if(!store)throw new BackupError('Armazenamento de backups indisponível. Nenhuma alteração foi feita.');return store;}
const isD1=(store:R2Bucket|D1Database):store is D1Database=>'prepare' in store;
function parseData(raw:string){const data=JSON.parse(raw);if(!data||!['clients','loans','payments'].every(k=>Array.isArray(data[k]))||(data.agreements!==undefined&&!Array.isArray(data.agreements)))throw new BackupError('Esta cópia não contém dados válidos do Credit Control.',400);return data;}
const idFor=(version:number,checksum:string)=>String(Number.MAX_SAFE_INTEGER-version).padStart(16,'0')+'-'+checksum+'.json';
function payloadFor(owner:string,row:AccountRow,reason:string,checksum:string,created:string){return JSON.stringify({format:FORMAT,owner,version:row.version,created,reason,checksum,raw:row.data});}
function counts(row:AccountRow){let d:any={},valid=true;try{d=parseData(row.data)}catch{valid=false}return {valid,clients:Number(d.clients?.length||0),loans:Number(d.loans?.length||0),agreements:Number(d.agreements?.length||0),payments:Number(d.payments?.length||0)}}
function backupItem(id:string,created:string,version:number,reason:string,valid:boolean,size:number,c:{clients:number;loans:number;agreements:number;payments:number}){return {id,created,version,reason,valid,size,counts:c};}
export async function snapshotAccount(store:Store,owner:string,row:AccountRow,reason:string){
 const s=requireStore(store);if(!Number.isSafeInteger(row.version)||row.version<0)throw new BackupError('Versão inválida para backup.');
 const checksum=await hash(row.data),id=idFor(row.version,checksum),created=new Date().toISOString(),c=counts(row),payload=payloadFor(owner,row,reason,checksum,created);
 if(isD1(s)){
  await s.prepare('INSERT OR IGNORE INTO credit_account_backups(owner,id,created,version,reason,checksum,valid,clients,loans,agreements,payments,payload) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').bind(owner,id,created,row.version,reason,checksum,c.valid?1:0,c.clients,c.loans,c.agreements,c.payments,payload).run();
  const saved=await s.prepare('SELECT created,checksum FROM credit_account_backups WHERE owner=? AND id=?').bind(owner,id).first<{created:string;checksum:string}>();
  if(!saved||saved.checksum!==checksum)throw new BackupError('Não foi possível confirmar a gravação do backup.');
  return {id,created:saved.created,version:row.version};
 }
 const key=prefix(owner)+id,old=await s.head(key);if(old)return {id,created:old.customMetadata?.created||old.uploaded.toISOString(),version:row.version};
 await s.put(key,payload,{onlyIf:new Headers({'If-None-Match':'*'}),httpMetadata:{contentType:'application/json',cacheControl:'no-store'},customMetadata:{created,version:String(row.version),reason,checksum,valid:String(c.valid),clients:String(c.clients),loans:String(c.loans),agreements:String(c.agreements),payments:String(c.payments)}});
 const verified=await s.head(key);if(!verified||verified.customMetadata?.checksum!==checksum)throw new BackupError('Não foi possível confirmar a gravação do backup.');
 return {id,created:verified.customMetadata?.created||created,version:row.version};
}
export async function listBackups(store:Store,owner:string,cursor?:string){
 const s=requireStore(store);
 if(isD1(s)){
  const start=cursor&&validId(cursor)?cursor:null,q=start?'SELECT id,created,version,reason,valid,clients,loans,agreements,payments,length(payload) AS size FROM credit_account_backups WHERE owner=? AND id>? ORDER BY id COLLATE BINARY ASC LIMIT 51':'SELECT id,created,version,reason,valid,clients,loans,agreements,payments,length(payload) AS size FROM credit_account_backups WHERE owner=? ORDER BY id COLLATE BINARY ASC LIMIT 51';
  const r=start?await s.prepare(q).bind(owner,start).all<any>():await s.prepare(q).bind(owner).all<any>(),rows=r.results||[],truncated=rows.length>50,items=rows.slice(0,50);
  return {items:items.map(o=>backupItem(o.id,o.created,Number(o.version),o.reason,Boolean(o.valid),Number(o.size),{clients:Number(o.clients),loans:Number(o.loans),agreements:Number(o.agreements),payments:Number(o.payments)})),cursor:truncated?items.at(-1)?.id||null:null};
 }
 const opts:R2ListOptions & {include:string[]}={prefix:prefix(owner),limit:50,cursor,include:['customMetadata']},r=await s.list(opts);
 return {items:r.objects.map(o=>{const m=o.customMetadata||{};return backupItem(o.key.slice(prefix(owner).length),m.created||o.uploaded.toISOString(),Number(m.version||0),m.reason||'automático',m.valid!=='false',o.size,{clients:Number(m.clients||0),loans:Number(m.loans||0),agreements:Number(m.agreements||0),payments:Number(m.payments||0)});}),cursor:r.truncated?r.cursor:null};
}
export async function readBackup(store:Store,owner:string,id:string){
 if(!validId(id))throw new BackupError('Identificação de backup inválida.',400);
 const s=requireStore(store);let raw:string,storedHash:string|undefined;
 if(isD1(s)){const o=await s.prepare('SELECT payload,checksum FROM credit_account_backups WHERE owner=? AND id=?').bind(owner,id).first<{payload:string;checksum:string}>();if(!o)throw new BackupError('Backup não encontrado nesta conta.',404);raw=o.payload;storedHash=o.checksum}
 else{const o=await s.get(prefix(owner)+id);if(!o)throw new BackupError('Backup não encontrado nesta conta.',404);raw=await o.text();storedHash=o.customMetadata?.checksum}
 let p:any;try{p=JSON.parse(raw)}catch{throw new BackupError('Não foi possível ler esta cópia.',400)}
 if(p.format!==FORMAT||p.owner!==owner||typeof p.raw!=='string'||!Number.isSafeInteger(p.version))throw new BackupError('Backup inválido para esta conta.',400);
 const checksum=await hash(p.raw);if(checksum!==p.checksum||checksum!==storedHash||id!==idFor(p.version,checksum))throw new BackupError('A verificação de integridade do backup falhou.',400);
 return {...p,data:parseData(p.raw)};
}
export async function restoreAccount(db:D1Database,store:Store,owner:string,id:string,expectedVersion:number,backupOwner=owner){
 const backup=await readBackup(store,backupOwner,id),row=await db.prepare('SELECT data,version FROM credit_accounts WHERE owner=?').bind(owner).first<AccountRow>();
 if(!Number.isSafeInteger(expectedVersion)||(row?.version||0)!==expectedVersion)throw new BackupError('Os dados mudaram em outra janela. Atualize os backups e confira novamente.',409);
 if(row)await snapshotAccount(store,backupOwner,row,'antes de restaurar');
 const latest=await listBackups(store,backupOwner),next=Math.max(row?.version||0,backup.version,...latest.items.map(b=>b.version))+1;
 if(!Number.isSafeInteger(next))throw new BackupError('Limite de versões atingido.');
 const data=backup.data;let audit:any[]=[];try{audit=JSON.parse(row?.data||'{}').audit||[]}catch{};const events=new Map([...(data.audit||[]),...audit].map((e:any)=>[e.id,e]));data.audit=[...events.values()].sort((a:any,b:any)=>String(a.date).localeCompare(String(b.date)));data.agreements??=[];data.audit.push({id:crypto.randomUUID(),type:'restore',date:new Date().toISOString(),backupId:id,backupVersion:backup.version});
 const raw=JSON.stringify(data),r=row?await db.prepare('UPDATE credit_accounts SET data=?,version=? WHERE owner=? AND version=?').bind(raw,next,owner,row.version).run():await db.prepare('INSERT OR IGNORE INTO credit_accounts(owner,data,version,backup_owner) VALUES(?,?,?,?)').bind(owner,raw,next,backupOwner).run();
 if(!r.meta.changes)throw new BackupError('Outra janela alterou os dados. A restauração não foi aplicada.',409);
 let warning='';try{await snapshotAccount(store,backupOwner,{data:raw,version:next},'restauração concluída')}catch{warning='Restauração concluída. A cópia anterior está guardada, mas a nova cópia está pendente. Abra Backups para tentar novamente.'}
 return {data,version:next,backupWarning:warning};
}
