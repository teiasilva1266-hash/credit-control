export async function wasTransferredOut(db:D1Database,userId:string){
  const row=await db.prepare("SELECT id FROM credit_account_transfers WHERE source_owner=? AND status='completed' LIMIT 1").bind(userId).first<{id:string}>();
  return !!row;
}

export async function accountBackupOwner(db:D1Database,userId:string){
  const row=await db.prepare("SELECT backup_owner FROM credit_accounts WHERE owner=?").bind(userId).first<{backup_owner:string|null}>();
  return row?.backup_owner||userId;
}
