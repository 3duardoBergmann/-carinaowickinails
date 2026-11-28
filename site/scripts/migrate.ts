import './env.ts';
import { openDb, migrate } from '../src/lib/db/driver.ts';

const db = await openDb();
console.log(`Migrando banco (${db.kind})…`);
const applied = await migrate(db, 'supabase/migrations');
console.log(applied.length ? `${applied.length} migração(ões) aplicada(s).` : 'Banco já está atualizado.');
await db.close();
