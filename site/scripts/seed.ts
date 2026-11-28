import './env.ts';
import fs from 'node:fs';
import { openDb, migrate } from '../src/lib/db/driver.ts';

// Uso: npm run db:seed              -> catálogo real (agenda pública continua fechada)
//      npm run db:seed -- --demo-open -> também abre a agenda pública (somente ambiente local de testes)
const db = await openDb();
await migrate(db, 'supabase/migrations', () => {});
// só semeia um banco novo: nunca recria serviços ou jornadas que a administradora já alterou
const [{ n: existing }] = await db.query<{ n: number }>(`select count(*)::int as n from professionals`);
if (existing === 0 || process.argv.includes('--force')) {
  await db.exec(fs.readFileSync('supabase/seed.sql', 'utf8'));
} else {
  console.log('Banco já possui dados: catálogo inicial não reaplicado.');
}
if (process.argv.includes('--demo-open')) {
  if (db.kind !== 'pglite') throw new Error('--demo-open só é permitido no banco local (PGlite).');
  await db.query(`update settings set booking_enabled = true where id = 1`);
  console.log('Agenda pública ABERTA no banco local de desenvolvimento.');
}
const [{ n }] = await db.query<{ n: number }>(`select count(*)::int as n from services`);
console.log(`Seed concluído (${db.kind}): ${n} serviços no catálogo.`);
await db.close();
