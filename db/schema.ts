import {sql} from 'drizzle-orm';
import {index,integer,primaryKey,sqliteTable,text,uniqueIndex} from 'drizzle-orm/sqlite-core';

export const accounts=sqliteTable('credit_accounts',{
  owner:text('owner').primaryKey(),
  data:text('data').notNull(),
  version:integer('version').notNull().default(0),
  backupOwner:text('backup_owner').notNull().default(''),
  transferId:text('transfer_id'),
});

export const accountTransfers=sqliteTable('credit_account_transfers',{
  id:text('id').primaryKey(),
  sourceOwner:text('source_owner').notNull(),
  targetOwner:text('target_owner'),
  targetEmail:text('target_email'),
  targetName:text('target_name'),
  tokenHash:text('token_hash'),
  status:text('status').notNull(),
  expectedVersion:integer('expected_version'),
  createdAt:integer('created_at').notNull(),
  expiresAt:integer('expires_at').notNull(),
  acceptedAt:integer('accepted_at'),
  completedAt:integer('completed_at'),
},table=>[
  uniqueIndex('credit_account_transfers_token_hash_unique').on(table.tokenHash),
  uniqueIndex('credit_account_transfers_one_open_source').on(table.sourceOwner).where(sql`status IN ('pending', 'accepted')`),
  uniqueIndex('credit_account_transfers_one_open_target').on(table.targetOwner).where(sql`target_owner IS NOT NULL AND status = 'accepted'`),
  index('credit_account_transfers_source_status').on(table.sourceOwner,table.status),
  index('credit_account_transfers_target_status').on(table.targetOwner,table.status),
]);


export const accountBackups=sqliteTable('credit_account_backups',{
  owner:text('owner').notNull(),
  id:text('id').notNull(),
  created:text('created').notNull(),
  version:integer('version').notNull(),
  reason:text('reason').notNull(),
  checksum:text('checksum').notNull(),
  valid:integer('valid').notNull(),
  clients:integer('clients').notNull(),
  loans:integer('loans').notNull(),
  agreements:integer('agreements').notNull(),
  payments:integer('payments').notNull(),
  payload:text('payload').notNull(),
},table=>[primaryKey({columns:[table.owner,table.id]})]);
