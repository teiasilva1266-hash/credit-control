/**
 * Render/PostgreSQL adapters for the original V48 data and backup modules.
 * The adapters replace only the hosting/storage boundary, not financial logic.
 */
import { Pool } from 'pg';

type PgGlobal = typeof globalThis & { __creditControlPool?: Pool; __creditControlSchema?: Promise<void> };
const runtime = globalThis as PgGlobal;

function getPool(): Pool {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL não está configurada.');
  if (!runtime.__creditControlPool) {
    runtime.__creditControlPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 5,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      ...(process.env.PGSSLMODE === 'require' ? { ssl: { rejectUnauthorized: false } } : {}),
    });
  }
  return runtime.__creditControlPool;
}

async function ensureSchema(): Promise<void> {
  if (!runtime.__creditControlSchema) {
    runtime.__creditControlSchema = (async () => {
      const pool = getPool();
      await pool.query(`CREATE TABLE IF NOT EXISTS credit_accounts (
        owner TEXT PRIMARY KEY NOT NULL,
        data TEXT NOT NULL,
        version INTEGER NOT NULL DEFAULT 0
      )`);
      await pool.query(`CREATE TABLE IF NOT EXISTS credit_backup_objects (
        key TEXT PRIMARY KEY NOT NULL,
        body TEXT NOT NULL,
        custom_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
        uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )`);
    })().catch((error) => {
      runtime.__creditControlSchema = undefined;
      throw error;
    });
  }
  await runtime.__creditControlSchema;
}

function convertSql(source: string): string {
  let sql = source.trim();
  const ignoreInsert = /^INSERT\s+OR\s+IGNORE\s+INTO\s+/i.test(sql);
  if (ignoreInsert) sql = sql.replace(/^INSERT\s+OR\s+IGNORE\s+INTO\s+/i, 'INSERT INTO ');
  let index = 0;
  sql = sql.replace(/\?/g, () => `$${++index}`);
  if (ignoreInsert && !/\bON\s+CONFLICT\b/i.test(sql)) sql = sql.replace(/;?$/, ' ON CONFLICT DO NOTHING');
  return sql;
}

/** Small D1-compatible surface used by unchanged V48 endpoints/modules. */
export function getRenderDatabase(): any {
  return {
    prepare(source: string) {
      const sql = convertSql(source);
      return {
        bind(...values: unknown[]) {
          return {
            async first(column?: string) {
              await ensureSchema();
              const result = await getPool().query(sql, values);
              const row = result.rows[0] ?? null;
              return column && row ? row[column] ?? null : row;
            },
            async all() {
              await ensureSchema();
              const result = await getPool().query(sql, values);
              return { results: result.rows, success: true, meta: { changes: result.rowCount ?? 0 } };
            },
            async run() {
              await ensureSchema();
              const result = await getPool().query(sql, values);
              return { success: true, meta: { changes: result.rowCount ?? 0 } };
            },
          };
        },
      };
    },
  };
}

function metadata(value: unknown): Record<string, string> {
  if (!value) return {};
  if (typeof value === 'string') {
    try { return JSON.parse(value) as Record<string, string>; } catch { return {}; }
  }
  return value as Record<string, string>;
}

async function bodyText(value: unknown): Promise<string> {
  if (typeof value === 'string') return value;
  if (value instanceof ArrayBuffer) return new TextDecoder().decode(value);
  if (ArrayBuffer.isView(value)) return new TextDecoder().decode(value as Uint8Array);
  if (value instanceof ReadableStream) return await new Response(value).text();
  return String(value ?? '');
}

/** Immutable PostgreSQL-backed object storage implementing the R2 methods V48 uses. */
export function getRenderBackupBucket(): any {
  return {
    async head(key: string) {
      await ensureSchema();
      const result = await getPool().query(
        'SELECT custom_metadata, uploaded_at, octet_length(body) AS size FROM credit_backup_objects WHERE key=$1',
        [key],
      );
      const row = result.rows[0];
      if (!row) return null;
      return { customMetadata: metadata(row.custom_metadata), uploaded: new Date(row.uploaded_at), size: Number(row.size) };
    },
    async put(key: string, value: unknown, options?: any) {
      await ensureSchema();
      const body = await bodyText(value);
      const custom = JSON.stringify(options?.customMetadata ?? {});
      await getPool().query(
        `INSERT INTO credit_backup_objects(key,body,custom_metadata) VALUES($1,$2,$3::jsonb)
         ON CONFLICT(key) DO NOTHING`,
        [key, body, custom],
      );
    },
    async list(options: { prefix?: string; limit?: number; cursor?: string } = {}) {
      await ensureSchema();
      const prefix = options.prefix ?? '';
      const limit = Math.min(1000, Math.max(1, options.limit ?? 50));
      const parsedOffset = Number.parseInt(options.cursor ?? '0', 10);
      const offset = Number.isSafeInteger(parsedOffset) && parsedOffset > 0 ? parsedOffset : 0;
      const result = await getPool().query(
        `SELECT key, custom_metadata, uploaded_at, octet_length(body) AS size
         FROM credit_backup_objects WHERE left(key,length($1))=$1
         ORDER BY key ASC LIMIT $2 OFFSET $3`,
        [prefix, limit + 1, offset],
      );
      const truncated = result.rows.length > limit;
      const rows = result.rows.slice(0, limit);
      return {
        objects: rows.map((row) => ({
          key: row.key,
          customMetadata: metadata(row.custom_metadata),
          uploaded: new Date(row.uploaded_at),
          size: Number(row.size),
        })),
        truncated,
        cursor: truncated ? String(offset + limit) : undefined,
      };
    },
    async get(key: string) {
      await ensureSchema();
      const result = await getPool().query(
        'SELECT body, custom_metadata, uploaded_at FROM credit_backup_objects WHERE key=$1',
        [key],
      );
      const row = result.rows[0];
      if (!row) return null;
      return {
        text: async () => row.body as string,
        customMetadata: metadata(row.custom_metadata),
        uploaded: new Date(row.uploaded_at),
      };
    },
  };
}

export async function checkRenderDatabase(): Promise<boolean> {
  await ensureSchema();
  await getPool().query('SELECT 1');
  return true;
}
