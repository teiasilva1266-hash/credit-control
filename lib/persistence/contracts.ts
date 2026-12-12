/**
 * Storage-neutral contracts for the Firebase migration.
 *
 * These interfaces deliberately contain no Firebase, Cloudflare, SQL or SDK
 * imports. Existing routes are not switched to them until an adapter is
 * implemented and tested against the same concurrency and backup guarantees.
 */

export type AccountData = {
  clients: unknown[];
  loans: unknown[];
  payments: unknown[];
  agreements?: unknown[];
  audit?: unknown[];
  [key: string]: unknown;
};

export type AccountSnapshot = {
  data: AccountData;
  version: number;
  backupOwner: string;
};

export type VersionedAccountWrite = {
  ownerId: string;
  expectedVersion: number;
  data: AccountData;
};

export type SavedAccount = {
  data: AccountData;
  version: number;
};

export type BackupMetadata = {
  id: string;
  ownerId: string;
  created: string;
  version: number;
  reason: string;
  checksum: string;
  valid: boolean;
  counts: {
    clients: number;
    loans: number;
    agreements: number;
    payments: number;
  };
  size: number;
};

export type BackupPage = {
  items: BackupMetadata[];
  cursor: string | null;
};

export type BackupPayload = {
  format: "credit-control-backup-v1";
  ownerId: string;
  version: number;
  created: string;
  reason: string;
  checksum: string;
  raw: string;
};

export type IncidentRecord = {
  id: string;
  code: string;
  area: "tela" | "dados" | "backups";
  status: number;
  occurrences: number;
  firstSeen: string;
  lastSeen: string;
  reviewedAt: string | null;
};

export type TransferRecord = {
  id: string;
  sourceOwnerId: string;
  targetOwnerId: string | null;
  status: "pending" | "accepted" | "completed" | "cancelled" | "expired";
  expectedVersion: number | null;
  createdAt: string;
  expiresAt: string;
  completedAt: string | null;
};

/**
 * Implementations must enforce owner scoping in the data layer, not merely
 * trust an ownerId supplied by a browser request.
 */
export interface AccountRepository {
  get(ownerId: string): Promise<AccountSnapshot | null>;
  createIfAbsent(ownerId: string, initialData: AccountData): Promise<AccountSnapshot>;
  save(write: VersionedAccountWrite): Promise<SavedAccount>;
  wasTransferredOut(ownerId: string): Promise<boolean>;
  getBackupOwner(ownerId: string): Promise<string>;
}

export interface BackupRepository {
  create(ownerId: string, snapshot: SavedAccount, reason: string): Promise<BackupMetadata>;
  list(ownerId: string, cursor?: string): Promise<BackupPage>;
  read(ownerId: string, backupId: string): Promise<BackupPayload>;
  restore(input: {
    ownerId: string;
    backupOwnerId: string;
    backupId: string;
    expectedVersion: number;
  }): Promise<SavedAccount>;
}

export interface IncidentRepository {
  record(ownerId: string, incident: Omit<IncidentRecord, "id" | "occurrences" | "firstSeen" | "lastSeen" | "reviewedAt">): Promise<string>;
  list(ownerId: string): Promise<IncidentRecord[]>;
  review(ownerId: string, incidentId: string, expectedLastSeen: string): Promise<boolean>;
}

export interface TransferRepository {
  get(transferId: string): Promise<TransferRecord | null>;
  listForOwner(ownerId: string): Promise<TransferRecord[]>;
  // Transfer state changes must be transactional and verify expected account version.
  complete(input: {
    transferId: string;
    actingOwnerId: string;
    expectedVersion: number;
  }): Promise<TransferRecord>;
}
