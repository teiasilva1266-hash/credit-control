CREATE TABLE credit_account_backups (
  owner TEXT NOT NULL,
  id TEXT NOT NULL,
  created TEXT NOT NULL,
  version INTEGER NOT NULL,
  reason TEXT NOT NULL,
  checksum TEXT NOT NULL,
  valid INTEGER NOT NULL,
  clients INTEGER NOT NULL DEFAULT 0,
  loans INTEGER NOT NULL DEFAULT 0,
  agreements INTEGER NOT NULL DEFAULT 0,
  payments INTEGER NOT NULL DEFAULT 0,
  payload TEXT NOT NULL,
  PRIMARY KEY (owner, id)
);
