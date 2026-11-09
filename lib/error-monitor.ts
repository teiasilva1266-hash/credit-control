// Only fixed diagnostic codes are accepted. Never store error messages, stacks,
// request bodies, client names, financial values, URLs or credentials.
export const errorCodes = {
 retry: ['Recuperação automática iniciada', 'O agente repetiu uma leitura ou tentou reabrir a tela uma vez.'],
 recovered: ['Leitura recuperada automaticamente', 'O serviço respondeu com sucesso à segunda tentativa.'],
 unresolved: ['Recuperação precisa de atenção', 'A tentativa automática não resolveu. Verifique a conexão ou procure suporte.'],
 runtime: ['Falha na tela', 'Atualize a página. Se repetir, informe este código ao suporte.'],
 promise: ['Falha em uma tarefa da tela', 'Confira a operação antes de tentar novamente.'],
 network: ['Conexão interrompida', 'Verifique a internet e atualize os dados antes de repetir um pagamento.'],
 service: ['Serviço indisponível', 'Tente carregar os dados novamente em alguns instantes.'],
 session: ['Sessão ou acesso indisponível', 'Entre novamente com a mesma conta.'],
 conflict: ['Dados alterados em outra janela', 'Atualize os dados antes de repetir a operação.'],
 backup: ['Backup pendente', 'Abra Backups e use Criar cópia agora.'],
 test: ['Teste do receptor', 'Evento de teste; não representa uma falha financeira.'],
} as const;
export type Incident = {code:keyof typeof errorCodes; area:'tela'|'dados'|'backups'; status:number};
export function cleanIncident(value:any):Incident|null {
 if(!value || !Object.hasOwn(errorCodes,value.code) || !['tela','dados','backups'].includes(value.area))return null;
 return {code:value.code,area:value.area,status:[0,401,403,409,500,502,503,504].includes(value.status)?value.status:0};
}
export function responseIncident(status:number,area:Incident['area']):Incident|null {
 const code=status===401||status===403?'session':status===409?'conflict':status>=500?'service':null;
 return code?cleanIncident({code,area,status}):null;
}
async function ensure(db:any){
 await db.prepare(`CREATE TABLE IF NOT EXISTS credit_error_monitor (
 owner TEXT NOT NULL, fingerprint TEXT NOT NULL, code TEXT NOT NULL, area TEXT NOT NULL,
 status INTEGER NOT NULL, occurrences INTEGER NOT NULL DEFAULT 1,
 first_seen TEXT NOT NULL, last_seen TEXT NOT NULL, reviewed_at TEXT,
 PRIMARY KEY(owner,fingerprint))`).run();
}
export async function recordIncident(db:any,owner:string,input:any){
 const event=cleanIncident(input);if(!event)throw Error('Evento inválido');
 await ensure(db);const now=new Date().toISOString(),key=`${event.code}:${event.area}:${event.status}`;
 // Atomic grouping keeps storage bounded and makes concurrent reports safe.
 await db.prepare(`INSERT INTO credit_error_monitor(owner,fingerprint,code,area,status,first_seen,last_seen)
 VALUES(?,?,?,?,?,?,?) ON CONFLICT(owner,fingerprint) DO UPDATE SET
 occurrences=occurrences+1,last_seen=excluded.last_seen,reviewed_at=NULL`)
 .bind(owner,key,event.code,event.area,event.status,now,now).run();
 return key;
}
export async function listIncidents(db:any,owner:string){await ensure(db);return (await db.prepare('SELECT fingerprint,code,area,status,occurrences,first_seen,last_seen,reviewed_at FROM credit_error_monitor WHERE owner=? ORDER BY last_seen DESC').bind(owner).all()).results;}
export async function reviewIncident(db:any,owner:string,key:string,lastSeen:string){await ensure(db);return (await db.prepare('UPDATE credit_error_monitor SET reviewed_at=? WHERE owner=? AND fingerprint=? AND last_seen=?').bind(new Date().toISOString(),owner,key,lastSeen).run()).meta.changes;}
