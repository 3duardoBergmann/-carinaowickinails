import 'server-only';
import path from 'node:path';
import { openDb, migrate, type Db } from './driver';

const g = globalThis as unknown as { __coDb?: Promise<Db> };

/** Conexão única por processo. No banco local, aplica migrações pendentes automaticamente. */
export function getDb(): Promise<Db> {
  if (!g.__coDb) {
    g.__coDb = (async () => {
      const db = await openDb();
      if (db.kind === 'pglite') {
        await migrate(db, path.join(process.cwd(), 'supabase', 'migrations'), () => {});
      }
      return db;
    })().catch((e) => {
      g.__coDb = undefined;
      throw e;
    });
  }
  return g.__coDb;
}

export { DbError } from './driver';
