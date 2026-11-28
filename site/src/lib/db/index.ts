import 'server-only';
import path from 'node:path';
import { openDb, migrate, migrateList, type Db } from './driver';
import { DEMO, DEMO_ADMIN } from '@/lib/demo';

const g = globalThis as unknown as { __coDb?: Promise<Db> };

/** Conexão única por processo. No banco local, aplica migrações pendentes automaticamente. */
export function getDb(): Promise<Db> {
  if (!g.__coDb) {
    g.__coDb = (async () => {
      if (DEMO && !process.env.DATABASE_URL) return openDemoDb();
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

/**
 * Banco da demonstração: PostgreSQL em memória com o catálogo real,
 * agenda aberta, login de demonstração e algumas reservas fictícias.
 */
async function openDemoDb(): Promise<Db> {
  const { MIGRATIONS, SEED_SQL } = await import('./sql-bundle.generated');
  const { hashPassword } = await import('@/lib/security/crypto');
  const db = await openDb({ memory: true });
  await migrateList(db, MIGRATIONS, () => {});
  await db.exec(SEED_SQL);
  await db.query(`update settings set booking_enabled = true, hours_confirmed = true where id = 1`);
  await db.query(`insert into admin_users (id, email, name, password_hash) values ($1, $2, $3, $4)`, [
    DEMO_ADMIN.id,
    DEMO_ADMIN.email,
    DEMO_ADMIN.name,
    await hashPassword(DEMO_ADMIN.password),
  ]);
  await seedDemoBookings(db).catch((e) => console.error('[demo] reservas de exemplo', e));
  return db;
}

async function seedDemoBookings(db: Db) {
  const carina = '7c0d1a52-3f7e-4a43-9a51-0c5d8f1a0001';
  const examples = [
    { name: 'Cliente Exemplo Ana', svc: ['5e1f0a11-0000-4000-8000-000000000005'], pick: 1 },
    { name: 'Cliente Exemplo Bia', svc: ['5e1f0a11-0000-4000-8000-000000000001'], pick: 4 },
    { name: 'Cliente Exemplo Carla', svc: ['5e1f0a11-0000-4000-8000-000000000003', '5e1f0a11-0000-4000-8000-000000000011'], pick: 2 },
    { name: 'Cliente Exemplo Duda', svc: ['5e1f0a11-0000-4000-8000-000000000007'], pick: 6 },
    { name: 'Cliente Exemplo Elisa', svc: ['5e1f0a11-0000-4000-8000-000000000002'], pick: 3 },
  ];
  let n = 0;
  for (const [i, ex] of examples.entries()) {
    const chain = JSON.stringify(ex.svc.map((s) => ({ service_id: s, professional_id: carina })));
    const days = await db.query<{ d: string }>(
      `select d::text as d from available_days(current_date + 1, current_date + 14, $1::jsonb) d`,
      [chain],
    );
    const day = days[i % Math.max(days.length, 1)]?.d;
    if (!day) continue;
    const slots = await db.query<{ s: Date }>(`select s from available_slots($1::date, $2::jsonb) s order by s`, [day, chain]);
    const start = slots[Math.min(ex.pick, slots.length - 1)]?.s;
    if (!start) continue;
    let t = new Date(start).getTime();
    const items = [];
    for (const s of ex.svc) {
      const [{ duration_min }] = await db.query<{ duration_min: number }>(`select duration_min from services where id = $1`, [s]);
      items.push({ service_id: s, professional_id: carina, starts_at: new Date(t).toISOString() });
      t += duration_min * 60_000;
    }
    n += 1;
    await db.query(`select create_booking($1::jsonb)`, [
      JSON.stringify({
        admin: true,
        source: 'admin',
        actor: 'demonstração',
        customer: { name: ex.name, phone: `555190000000${n}` },
        notes: 'Reserva fictícia da demonstração',
        items,
      }),
    ]);
  }
}

export { DbError } from './driver';
