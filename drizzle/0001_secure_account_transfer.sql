ALTER TABLE credit_accounts ADD COLUMN backup_owner text NOT NULL DEFAULT '';
ALTER TABLE credit_accounts ADD COLUMN transfer_id text;

CREATE TABLE credit_account_transfers (
  id text PRIMARY KEY NOT NULL,
  source_owner text NOT NULL,
  target_owner text,
  target_email text,
  target_name text,
  token_hash text UNIQUE,
  status text NOT NULL CHECK (status IN ('pending', 'accepted', 'completed', 'cancelled', 'expired')),
  expected_version integer,
  created_at integer NOT NULL,
  expires_at integer NOT NULL,
  accepted_at integer,
  completed_at integer
);

CREATE UNIQUE INDEX credit_account_transfers_one_open_source
  ON credit_account_transfers(source_owner)
  WHERE status IN ('pending', 'accepted');

CREATE UNIQUE INDEX credit_account_transfers_one_open_target
  ON credit_account_transfers(target_owner)
  WHERE target_owner IS NOT NULL AND status = 'accepted';

CREATE INDEX credit_account_transfers_source_status
  ON credit_account_transfers(source_owner, status);

CREATE INDEX credit_account_transfers_target_status
  ON credit_account_transfers(target_owner, status);
