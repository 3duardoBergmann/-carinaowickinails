/**
 * Camada única de acesso ao PostgreSQL.
 *
 * - Produção: Supabase (PostgreSQL gerenciado) via DATABASE_URL, conexão de servidor.
 * - Desenvolvimento/testes sem Supabase: PGlite, um PostgreSQL 17 real embutido,
 *   persistido em disco (PGLITE_DATA_DIR) ou em memória (testes isolados).
 *
 * As mesmas migrações SQL de supabase/migrations rodam nos dois casos.
 * Este módulo é usado apenas no servidor e em scripts Node.
 */

export interface Queryable {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  /** Executa um script com vários comandos, sem parâmetros. */
  exec(sql: string): Promise<void>;
}

export interface Db extends Queryable {
  kind: 'postgres' | 'pglite';
  tx<T>(fn: (q: Queryable) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

export class DbError extends Error {
  code?: string;
  constraint?: string;
  constructor(message: string, code?: string, constraint?: string) {
    super(message);
    this.code = code;
    this.constraint = constraint;
  }
}

function wrapError(e: unknown): DbError {
  const err = e as { message?: string; code?: string; constraint?: string; constraint_name?: string };
  return new DbError(err?.message ?? String(e), err?.code, err?.constraint ?? err?.constraint_name);
}

async function createPostgres(url: string): Promise<Db> {
  const { default: postgres } = await import('postgres');
  const sql = postgres(url, {
    max: Number(process.env.DATABASE_POOL_MAX ?? 5),
    prepare: false, // compatível com o pooler do Supabase (modo transação)
    idle_timeout: 20,
    ssl: url.includes('localhost') || url.includes('127.0.0.1') ? false : 'require',
  });
  const run = async <T>(q: { unsafe: typeof sql.unsafe }, text: string, params: unknown[] = []) => {
    try {
      return (await q.unsafe(text, params as never[])) as unknown as T[];
    } catch (e) {
      throw wrapError(e);
    }
  };
  return {
    kind: 'postgres',
    query: (text, params) => run(sql, text, params),
    exec: async (text) => {
      await run(sql, text);
    },
    tx: async (fn) => {
      try {
        return (await sql.begin(async (t) =>
          fn({
            query: (text, params) => run(t as never, text, params),
            exec: async (text) => {
              await run(t as never, text);
            },
          }),
        )) as never;
      } catch (e) {
        throw e instanceof DbError ? e : wrapError(e);
      }
    },
    close: () => sql.end(),
  };
}

async function createPglite(dataDir?: string): Promise<Db> {
  const { PGlite } = await import('@electric-sql/pglite');
  const { btree_gist } = await import('@electric-sql/pglite/contrib/btree_gist');
  if (dataDir) {
    const fs = await import('node:fs');
    fs.mkdirSync(dataDir, { recursive: true });
  }
  const pg = await PGlite.create(dataDir ? `file://${dataDir.replace(/\\/g, '/')}` : undefined, {
    extensions: { btree_gist },
  });
  const run = async <T>(q: { query: typeof pg.query }, text: string, params: unknown[] = []) => {
    try {
      const r = await q.query(text, params);
      return r.rows as T[];
    } catch (e) {
      throw wrapError(e);
    }
  };
  return {
    kind: 'pglite',
    query: (text, params) => run(pg, text, params),
    exec: async (text) => {
      try {
        await pg.exec(text);
      } catch (e) {
        throw wrapError(e);
      }
    },
    tx: async (fn) => {
      try {
        return await pg.transaction(async (t) =>
          fn({
            query: (text, params) => run(t as never, text, params),
            exec: async (text) => {
              try {
                await t.exec(text);
              } catch (e) {
                throw wrapError(e);
              }
            },
          }),
        );
      } catch (e) {
        throw e instanceof DbError ? e : wrapError(e);
      }
    },
    close: () => pg.close(),
  };
}

export async function openDb(opts: { url?: string; dataDir?: string; memory?: boolean } = {}): Promise<Db> {
  const url = opts.url ?? process.env.DATABASE_URL;
  if (url && !opts.memory) return createPostgres(url);
  if (opts.memory) return createPglite(undefined);
  return createPglite(opts.dataDir ?? process.env.PGLITE_DATA_DIR ?? '.data/pglite');
}

export async function migrate(db: Db, migrationsDir: string, log = console.log): Promise<string[]> {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const files = fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();
  return migrateList(
    db,
    files.map((name) => ({ name, sql: fs.readFileSync(path.join(migrationsDir, name), 'utf8') })),
    log,
  );
}

/** Aplica migrações já carregadas em memória (usado em ambientes sem disco). */
export async function migrateList(db: Db, list: { name: string; sql: string }[], log = console.log): Promise<string[]> {
  await db.query(`create table if not exists _migrations (name text primary key, applied_at timestamptz not null default now())`);
  const done = new Set((await db.query<{ name: string }>(`select name from _migrations`)).map((r) => r.name));
  const applied: string[] = [];
  for (const m of [...list].sort((a, b) => a.name.localeCompare(b.name))) {
    if (done.has(m.name)) continue;
    await db.tx(async (q) => {
      await q.exec(m.sql);
      await q.query(`insert into _migrations (name) values ($1)`, [m.name]);
    });
    applied.push(m.name);
    log(`  ✓ ${m.name}`);
  }
  return applied;
}
