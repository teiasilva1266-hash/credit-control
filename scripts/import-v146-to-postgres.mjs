import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import pg from 'pg';

const { Pool } = pg;
const file = process.argv[2];
const databaseUrl = process.env.DATABASE_URL;
const owner = process.env.CC_OWNER_ID;
if (!file || !databaseUrl || !owner) {
  console.error('Uso: DATABASE_URL=... CC_OWNER_ID=... node scripts/import-v146-to-postgres.mjs /caminho/credit-control-backup-v146.json');
  process.exit(2);
}
const raw = await readFile(file, 'utf8');
const parsed = JSON.parse(raw);
for (const key of ['clients', 'loans', 'payments', 'agreements', 'audit', 'migrations']) {
  if (!Array.isArray(parsed[key])) throw new Error(`Backup recusado: campo ${key} ausente ou inválido.`);
}
const checksum = createHash('sha256').update(raw).digest('hex');
const pool = new Pool({ connectionString: databaseUrl, max: 1, connectionTimeoutMillis: 10000 });
const client = await pool.connect();
try {
  await client.query('BEGIN');
  await client.query(`CREATE TABLE IF NOT EXISTS credit_accounts (
    owner TEXT PRIMARY KEY NOT NULL,
    data TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 0
  )`);
  const existing = await client.query('SELECT owner, version FROM credit_accounts LIMIT 1');
  if (existing.rowCount) throw new Error('Importação bloqueada: já existe uma carteira no banco. Nenhum dado foi alterado.');
  await client.query('INSERT INTO credit_accounts(owner,data,version) VALUES($1,$2,0)', [owner, raw]);
  const verify = await client.query('SELECT data FROM credit_accounts WHERE owner=$1', [owner]);
  const storedHash = createHash('sha256').update(verify.rows[0].data).digest('hex');
  if (storedHash !== checksum || verify.rows[0].data !== raw) throw new Error('Falha de integridade: os bytes armazenados diferem do arquivo original.');
  await client.query('COMMIT');
  console.log(JSON.stringify({ imported: true, owner, version: 0, checksum, byteForByteMatchesSource: true,
    counts: Object.fromEntries(['clients','loans','agreements','payments','audit'].map(k => [k, parsed[k].length])) }, null, 2));
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  client.release();
  await pool.end();
}
