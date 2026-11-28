/**
 * Testes do motor de agendamento contra um PostgreSQL real e isolado
 * (PGlite em memória, recriado a cada teste). Nenhum dado pessoal real.
 */
import fs from 'node:fs';
import { beforeEach, afterEach, describe, expect, it } from 'vitest';
import { openDb, migrate, type Db } from '../src/lib/db/driver';
import {
  createBooking, getAvailableSlots, getAvailableDays, cancelBooking, rescheduleBooking,
  getBooking, getBookingByToken, setBookingStatus, updateBookingItem, type ChainItem,
} from '../src/lib/booking/engine';
import { BookingError } from '../src/lib/booking/errors';

const CARINA = '7c0d1a52-3f7e-4a43-9a51-0c5d8f1a0001';
const S = {
  alongamento: '5e1f0a11-0000-4000-8000-000000000001', // 90 min, R$210
  gel: '5e1f0a11-0000-4000-8000-000000000005',         // 60 min, R$90
  gelPe: '5e1f0a11-0000-4000-8000-000000000006',       // 60 min, R$90
};

let db: Db;

/** Próxima terça-feira com pelo menos 3 dias de distância (YYYY-MM-DD, horário de Brasília). */
function nextTuesday(offsetWeeks = 0): string {
  const d = new Date(Date.now() + 3 * 86_400_000);
  while (d.getUTCDay() !== 2) d.setUTCDate(d.getUTCDate() + 1);
  d.setUTCDate(d.getUTCDate() + 7 * offsetWeeks);
  return d.toISOString().slice(0, 10);
}
const at = (date: string, hhmm: string) => new Date(`${date}T${hhmm}:00-03:00`).toISOString();
const chain = (...ids: string[]): ChainItem[] => ids.map((serviceId) => ({ serviceId, professionalId: CARINA }));
const client = (n = 1) => ({ name: `Cliente Teste ${n}`, phone: `5551999${String(100000 + n).slice(-6)}` });

async function expectCode(p: Promise<unknown>, code: string) {
  await expect(p).rejects.toSatisfy((e: unknown) => e instanceof BookingError && e.code === code);
}

beforeEach(async () => {
  db = await openDb({ memory: true });
  await migrate(db, 'supabase/migrations', () => {});
  await db.exec(fs.readFileSync('supabase/seed.sql', 'utf8'));
  await db.query(`update settings set booking_enabled = true, min_notice_min = 120, buffer_min = 0`);
});
afterEach(async () => {
  await db.close();
});

describe('catálogo e disponibilidade', () => {
  it('calcula horários dentro da jornada para um serviço', async () => {
    const day = nextTuesday();
    const slots = await getAvailableSlots(db, chain(S.gel), day);
    expect(slots[0]).toBe(at(day, '09:00'));
    expect(slots.at(-1)).toBe(at(day, '19:00')); // 60 min terminando às 20:00
    expect(slots).toHaveLength(21);
  });

  it('múltiplos serviços consecutivos exigem o intervalo inteiro livre', async () => {
    const day = nextTuesday();
    const slots = await getAvailableSlots(db, chain(S.alongamento, S.gel), day); // 150 min
    expect(slots.at(-1)).toBe(at(day, '17:30'));
  });

  it('não oferece dias de folga (segunda e domingo) nem datas passadas', async () => {
    const day = nextTuesday();
    const monday = new Date(`${day}T12:00:00Z`);
    monday.setUTCDate(monday.getUTCDate() - 1);
    const days = await getAvailableDays(db, chain(S.gel), monday.toISOString().slice(0, 10), day);
    expect(days).toEqual([day]);
    const past = await getAvailableSlots(db, chain(S.gel), '2020-01-07');
    expect(past).toEqual([]);
  });

  it('respeita intervalo de almoço e exceções por data', async () => {
    const day = nextTuesday();
    await db.query(`update weekly_hours set break_start = '12:00', break_end = '13:00' where weekday = 2`);
    const slots = await getAvailableSlots(db, chain(S.gel), day);
    expect(slots).not.toContain(at(day, '11:30'));
    expect(slots).not.toContain(at(day, '12:00'));
    expect(slots).toContain(at(day, '13:00'));

    await db.query(`insert into schedule_exceptions (professional_id, date, closed) values ($1, $2, true)`, [CARINA, day]);
    expect(await getAvailableSlots(db, chain(S.gel), day)).toEqual([]);
  });

  it('nova profissional só aparece para os serviços habilitados e na sua jornada', async () => {
    const [{ id }] = await db.query<{ id: string }>(
      `insert into professionals (name) values ('Profissional Teste') returning id`,
    );
    await db.query(`insert into professional_services values ($1, $2)`, [id, S.gel]);
    await db.query(`insert into weekly_hours (professional_id, weekday, start_time, end_time) values ($1, 2, '14:00', '18:00')`, [id]);
    const day = nextTuesday();
    const slots = await getAvailableSlots(db, [{ serviceId: S.gel, professionalId: id }], day);
    expect(slots[0]).toBe(at(day, '14:00'));
    expect(slots.at(-1)).toBe(at(day, '17:00'));
    await expectCode(getAvailableSlots(db, [{ serviceId: S.alongamento, professionalId: id }], day), 'PROFESSIONAL_NOT_ENABLED');
  });
});

describe('reservas', () => {
  it('confirma reserva com valores oficiais e horários em sequência', async () => {
    const day = nextTuesday();
    const r = await createBooking(db, { items: chain(S.alongamento, S.gelPe), startsAt: at(day, '10:00'), customer: client() });
    expect(r.code).toMatch(/^[A-Z0-9]{6}$/);
    const b = await getBooking(db, r.id);
    expect(b?.status).toBe('confirmed');
    expect(b?.total_cents).toBe(30000);
    expect(b?.items.map((i) => i.starts_at.toISOString())).toEqual([at(day, '10:00'), at(day, '11:30')]);
    expect((await getBookingByToken(db, r.manageToken!))?.id).toBe(r.id);
  });

  it('recusa horário ocupado e o remove da lista', async () => {
    const day = nextTuesday();
    await createBooking(db, { items: chain(S.gel), startsAt: at(day, '10:00'), customer: client(1) });
    await expectCode(
      createBooking(db, { items: chain(S.gel), startsAt: at(day, '10:30'), customer: client(2) }),
      'SLOT_UNAVAILABLE',
    );
    const slots = await getAvailableSlots(db, chain(S.gel), day);
    expect(slots).not.toContain(at(day, '09:30'));
    expect(slots).not.toContain(at(day, '10:00'));
    expect(slots).not.toContain(at(day, '10:30'));
    expect(slots).toContain(at(day, '09:00'));
    expect(slots).toContain(at(day, '11:00'));
  });

  it('tentativas simultâneas no mesmo horário: apenas uma é aceita', async () => {
    const day = nextTuesday();
    const attempts = await Promise.allSettled(
      [1, 2, 3, 4, 5].map((n) =>
        createBooking(db, { items: chain(S.gel), startsAt: at(day, '15:00'), customer: client(n) }),
      ),
    );
    const ok = attempts.filter((a) => a.status === 'fulfilled');
    expect(ok).toHaveLength(1);
    const [{ n }] = await db.query<{ n: number }>(`select count(*)::int as n from booking_items where active`);
    expect(n).toBe(1);
  });

  it('a restrição de exclusão do banco bloqueia sobreposição mesmo fora das funções', async () => {
    const day = nextTuesday();
    const r = await createBooking(db, { items: chain(S.gel), startsAt: at(day, '09:00'), customer: client() });
    await expect(
      db.query(
        `insert into booking_items (booking_id, service_id, professional_id, service_name, duration_min, price_cents, starts_at, ends_at, blocked_until)
         values ($1, $2, $3, 'x', 60, 0, $4, $5, $5)`,
        [r.id, S.gel, CARINA, at(day, '09:30'), at(day, '10:30')],
      ),
    ).rejects.toMatchObject({ code: '23P01' });
  });

  it('envio repetido com a mesma chave não duplica a reserva', async () => {
    const day = nextTuesday();
    const input = { items: chain(S.gel), startsAt: at(day, '11:00'), customer: client(), idempotencyKey: 'chave-teste-123456' };
    const [a, b] = await Promise.all([createBooking(db, input), createBooking(db, input)]);
    expect(a.id).toBe(b.id);
    const [{ n }] = await db.query<{ n: number }>(`select count(*)::int as n from bookings`);
    expect(n).toBe(1);
  });

  it('alteração de preço não muda reservas já registradas', async () => {
    const day = nextTuesday();
    const r = await createBooking(db, { items: chain(S.gel), startsAt: at(day, '09:00'), customer: client() });
    await db.query(`update services set price_cents = 12000 where id = $1`, [S.gel]);
    const b = await getBooking(db, r.id);
    expect(b?.total_cents).toBe(9000);
    expect(b?.items[0].price_cents).toBe(9000);
    const r2 = await createBooking(db, { items: chain(S.gel), startsAt: at(day, '13:00'), customer: client(2) });
    expect((await getBooking(db, r2.id))?.total_cents).toBe(12000);
  });

  it('cancelamento libera o horário', async () => {
    const day = nextTuesday();
    const r = await createBooking(db, { items: chain(S.gel), startsAt: at(day, '16:00'), customer: client() });
    expect(await getAvailableSlots(db, chain(S.gel), day)).not.toContain(at(day, '16:00'));
    await cancelBooking(db, r.id, 'teste', 'pedido da cliente');
    expect((await getBooking(db, r.id))?.status).toBe('cancelled');
    expect(await getAvailableSlots(db, chain(S.gel), day)).toContain(at(day, '16:00'));
  });

  it('reagendamento move a sequência inteira e valida conflitos', async () => {
    const day = nextTuesday();
    const r = await createBooking(db, { items: chain(S.gel, S.gelPe), startsAt: at(day, '09:00'), customer: client(1) });
    await createBooking(db, { items: chain(S.gel), startsAt: at(day, '14:00'), customer: client(2) });
    await expectCode(rescheduleBooking(db, r.id, at(day, '13:30'), 'teste'), 'SLOT_UNAVAILABLE');
    await rescheduleBooking(db, r.id, at(day, '16:00'), 'teste');
    const b = await getBooking(db, r.id);
    expect(b?.items.map((i) => i.starts_at.toISOString())).toEqual([at(day, '16:00'), at(day, '17:00')]);
    expect(await getAvailableSlots(db, chain(S.gel), day)).toContain(at(day, '09:00'));
    const [{ n }] = await db.query<{ n: number }>(`select count(*)::int as n from booking_events where booking_id = $1`, [r.id]);
    expect(n).toBe(2); // created + rescheduled
  });

  it('bloqueio de horário impede reservas no período', async () => {
    const day = nextTuesday();
    await db.query(`insert into time_blocks (professional_id, starts_at, ends_at, reason) values ($1, $2, $3, 'curso')`, [
      CARINA, at(day, '13:00'), at(day, '15:00'),
    ]);
    const slots = await getAvailableSlots(db, chain(S.gel), day);
    expect(slots).not.toContain(at(day, '12:30'));
    expect(slots).not.toContain(at(day, '14:30'));
    expect(slots).toContain(at(day, '15:00'));
    await expectCode(createBooking(db, { items: chain(S.gel), startsAt: at(day, '13:00'), customer: client() }), 'SLOT_UNAVAILABLE');
  });

  it('intervalo entre atendimentos é respeitado', async () => {
    const day = nextTuesday();
    await db.query(`update settings set buffer_min = 15`);
    await createBooking(db, { items: chain(S.gel), startsAt: at(day, '09:00'), customer: client() });
    const slots = await getAvailableSlots(db, chain(S.gel), day);
    expect(slots).not.toContain(at(day, '10:00'));
    expect(slots).toContain(at(day, '10:30'));
  });

  it('agenda fechada recusa reserva pública, mas permite cadastro manual pela administradora', async () => {
    const day = nextTuesday();
    await db.query(`update settings set booking_enabled = false`);
    await expectCode(createBooking(db, { items: chain(S.gel), startsAt: at(day, '09:00'), customer: client() }), 'BOOKING_DISABLED');
    const r = await createBooking(db, {
      items: chain(S.gel), startsAt: at(day, '21:00'), customer: client(), admin: true, skipHours: true, actor: 'admin',
    });
    expect((await getBooking(db, r.id))?.source).toBe('admin');
  });

  it('recusa horário em cima da hora e celular inválido', async () => {
    const soon = new Date(Date.now() + 30 * 60_000);
    soon.setUTCMinutes(soon.getUTCMinutes() < 30 ? 30 : 60, 0, 0);
    await expectCode(
      createBooking(db, { items: chain(S.gel), startsAt: soon.toISOString(), customer: client() }),
      'TOO_SOON',
    );
    await expectCode(
      createBooking(db, { items: chain(S.gel), startsAt: at(nextTuesday(), '09:00'), customer: { name: 'Teste', phone: '5551333' } }),
      'INVALID_PHONE',
    );
  });

  it('administração: troca de horário de um item e reativação valida conflito', async () => {
    const day = nextTuesday();
    const a = await createBooking(db, { items: chain(S.gel), startsAt: at(day, '09:00'), customer: client(1) });
    const b = await getBooking(db, a.id);
    await updateBookingItem(db, b!.items[0].id, at(day, '18:00'), CARINA, 'admin');
    expect((await getBooking(db, a.id))?.items[0].starts_at.toISOString()).toBe(at(day, '18:00'));

    await cancelBooking(db, a.id, 'admin');
    await createBooking(db, { items: chain(S.gel), startsAt: at(day, '18:00'), customer: client(2) });
    await expectCode(setBookingStatus(db, a.id, 'confirmed', 'admin'), 'SLOT_UNAVAILABLE');
  });

  it('não deixa dados de clientes acessíveis ao papel público (RLS)', async () => {
    const day = nextTuesday();
    await createBooking(db, { items: chain(S.gel), startsAt: at(day, '09:00'), customer: client() });
    await db.exec(`grant usage on schema public to anon; grant select on services to anon;`);
    const services = await db.tx(async (t) => {
      await t.exec(`set local role anon`);
      return (await t.query<{ n: number }>(`select count(*)::int as n from services`))[0].n;
    });
    expect(services).toBeGreaterThan(0);
    await expect(
      db.tx(async (t) => {
        await t.exec(`set local role anon`);
        return t.query(`select * from customers`);
      }),
    ).rejects.toThrow(/permission denied/);
    await expect(
      db.tx(async (t) => {
        await t.exec(`set local role anon`);
        return t.query(`select create_booking('{}'::jsonb)`);
      }),
    ).rejects.toThrow(/permission denied/);
  });
});
