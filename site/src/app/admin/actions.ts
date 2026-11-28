'use server';

import { redirect, unstable_rethrow } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { getDb } from '@/lib/db';
import { requireAdmin, loginAdmin, logoutAdmin } from '@/lib/auth/admin';
import {
  cancelBooking, createBooking, rescheduleBooking, setBookingStatus, updateBookingItem,
} from '@/lib/booking/engine';
import { BookingError, fromDbError } from '@/lib/booking/errors';
import { normalizePhone } from '@/lib/phone';
import { localToISO } from '@/lib/format';

/* ------------------------------------------------------------ utilidades */

const s = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const b = (f: FormData, k: string) => f.get(k) === 'on' || f.get(k) === 'true';
const uuid = z.string().regex(/^[0-9a-f-]{36}$/i);
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Hora inválida');
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida');

function back(path: string, msg: { ok?: string; erro?: string }): never {
  const u = new URL(path, 'http://x');
  if (msg.ok) u.searchParams.set('ok', msg.ok);
  if (msg.erro) u.searchParams.set('erro', msg.erro);
  redirect(`${u.pathname}${u.search}`);
}

function errText(e: unknown) {
  if (e instanceof z.ZodError) return e.issues[0]?.message ?? 'Dados inválidos';
  if (e instanceof BookingError) return e.message;
  const be = fromDbError(e);
  if (be.code !== 'INTERNAL') return be.message;
  const m = (e as { message?: string; code?: string })?.message ?? '';
  if ((e as { code?: string })?.code === '23505') return 'Já existe um registro com esse nome.';
  if ((e as { code?: string })?.code === '23514') return 'Algum valor está fora do permitido. Confira os campos.';
  console.error('[admin]', m);
  return 'Não foi possível salvar. Confira os dados.';
}

async function guarded(path: string, fn: (actor: string) => Promise<string | void>) {
  const admin = await requireAdmin();
  let ok: string | void;
  try {
    ok = await fn(`admin:${admin.email}`);
  } catch (e) {
    unstable_rethrow(e);
    back(path, { erro: errText(e) });
  }
  revalidatePath('/admin', 'layout');
  revalidatePath('/');
  back(path, { ok: ok || 'Salvo.' });
}

/* ------------------------------------------------------------ sessão */

export async function loginAction(_: unknown, form: FormData) {
  try {
    await loginAdmin(s(form, 'email'), s(form, 'password'));
  } catch (e) {
    return { error: errText(e) };
  }
  redirect('/admin');
}

export async function logoutAction() {
  await logoutAdmin();
  redirect('/admin/login');
}

/* ------------------------------------------------------------ reservas */

export async function bookingStatusAction(form: FormData) {
  const id = uuid.parse(s(form, 'id'));
  const status = s(form, 'status');
  await guarded(`/admin/reservas/${id}`, async (actor) => {
    const db = await getDb();
    if (status === 'cancelled') {
      await cancelBooking(db, id, actor, s(form, 'reason') || 'cancelado pela administração');
      return 'Agendamento cancelado.';
    }
    await setBookingStatus(db, id, z.enum(['confirmed', 'completed', 'no_show']).parse(status), actor);
    return 'Status atualizado.';
  });
}

export async function rescheduleAction(form: FormData) {
  const id = uuid.parse(s(form, 'id'));
  await guarded(`/admin/reservas/${id}`, async (actor) => {
    const db = await getDb();
    const start = localToISO(date.parse(s(form, 'date')), time.parse(s(form, 'time')));
    await rescheduleBooking(db, id, start, actor, { admin: true, skipHours: b(form, 'skipHours') });
    return 'Agendamento reagendado.';
  });
}

export async function updateItemAction(form: FormData) {
  const bookingId = uuid.parse(s(form, 'bookingId'));
  await guarded(`/admin/reservas/${bookingId}`, async (actor) => {
    const db = await getDb();
    const start = localToISO(date.parse(s(form, 'date')), time.parse(s(form, 'time')));
    await updateBookingItem(db, uuid.parse(s(form, 'itemId')), start, uuid.parse(s(form, 'professionalId')), actor, b(form, 'skipHours'));
    return 'Serviço atualizado.';
  });
}

export async function createManualBookingAction(form: FormData) {
  const serviceIds = form.getAll('serviceId').map(String).filter(Boolean);
  await guarded('/admin/reservas/nova', async (actor) => {
    const phone = normalizePhone(s(form, 'phone'));
    if (!phone) throw new BookingError('INVALID_PHONE');
    if (!serviceIds.length) throw new BookingError('INVALID_ITEMS');
    const items = serviceIds.map((id) => ({ serviceId: uuid.parse(id), professionalId: uuid.parse(s(form, `pro_${id}`)) }));
    const db = await getDb();
    const r = await createBooking(db, {
      items,
      startsAt: localToISO(date.parse(s(form, 'date')), time.parse(s(form, 'time'))),
      customer: { name: s(form, 'name'), phone, email: s(form, 'email') || null },
      notes: s(form, 'notes'),
      admin: true,
      skipHours: b(form, 'skipHours'),
      source: b(form, 'imported') ? 'import' : 'admin',
      actor,
    });
    redirect(`/admin/reservas/${r.id}?ok=${encodeURIComponent(`Reserva ${r.code} criada.`)}`);
  });
}

/* ------------------------------------------------------------ serviços */

const serviceSchema = z.object({
  name: z.string().min(2, 'Nome muito curto').max(80),
  category: z.string().min(2, 'Informe a categoria').max(40),
  description: z.string().max(300),
  price: z.string().transform((v, ctx) => {
    const n = Math.round(Number(v.replace(/\./g, '').replace(',', '.')) * 100);
    if (!Number.isFinite(n) || n < 0) {
      ctx.addIssue({ code: 'custom', message: 'Preço inválido' });
      return z.NEVER;
    }
    return n;
  }),
  duration: z.coerce.number().int().min(5, 'Duração mínima de 5 min').max(600).refine((n) => n % 5 === 0, 'Use múltiplos de 5 minutos'),
  sort: z.coerce.number().int().default(0),
});

export async function saveServiceAction(form: FormData) {
  const id = s(form, 'id');
  await guarded('/admin/servicos', async () => {
    const v = serviceSchema.parse({
      name: s(form, 'name'), category: s(form, 'category'), description: s(form, 'description'),
      price: s(form, 'price'), duration: s(form, 'duration'), sort: s(form, 'sort') || '0',
    });
    const pros = form.getAll('professionals').map(String).filter((x) => uuid.safeParse(x).success);
    const db = await getDb();
    await db.tx(async (q) => {
      let sid = id;
      if (sid) {
        await q.query(
          `update services set name=$2, category=$3, description=$4, price_cents=$5, duration_min=$6, sort=$7, active=$8, updated_at=now() where id=$1`,
          [uuid.parse(sid), v.name, v.category, v.description, v.price, v.duration, v.sort, b(form, 'active')],
        );
      } else {
        const [r] = await q.query<{ id: string }>(
          `insert into services (name, category, description, price_cents, duration_min, sort, active) values ($1,$2,$3,$4,$5,$6,true) returning id`,
          [v.name, v.category, v.description, v.price, v.duration, v.sort],
        );
        sid = r.id;
      }
      await q.query(`delete from professional_services where service_id = $1`, [sid]);
      for (const p of pros) await q.query(`insert into professional_services values ($1, $2) on conflict do nothing`, [p, sid]);
    });
    return id ? 'Serviço atualizado. Reservas já feitas mantêm o valor original.' : 'Serviço cadastrado.';
  });
}

/* ------------------------------------------------------------ profissionais */

export async function saveProfessionalAction(form: FormData) {
  const id = s(form, 'id');
  const path = id ? `/admin/profissionais/${id}` : '/admin/profissionais';
  await guarded(path, async () => {
    const name = z.string().min(2, 'Nome muito curto').max(80).parse(s(form, 'name'));
    const bio = z.string().max(200).parse(s(form, 'bio'));
    const db = await getDb();
    if (id) {
      await db.query(`update professionals set name=$2, bio=$3, active=$4, updated_at=now() where id=$1`, [uuid.parse(id), name, bio, b(form, 'active')]);
      const services = form.getAll('services').map(String).filter((x) => uuid.safeParse(x).success);
      if (form.has('servicesForm')) {
        await db.tx(async (q) => {
          await q.query(`delete from professional_services where professional_id = $1`, [id]);
          for (const sid of services) await q.query(`insert into professional_services values ($1, $2)`, [id, sid]);
        });
      }
      return 'Profissional atualizada.';
    }
    const [r] = await db.query<{ id: string }>(`insert into professionals (name, bio) values ($1, $2) returning id`, [name, bio]);
    redirect(`/admin/profissionais/${r.id}?ok=${encodeURIComponent('Profissional cadastrada. Defina a jornada e os serviços.')}`);
  });
}

export async function saveWeeklyHoursAction(form: FormData) {
  const id = uuid.parse(s(form, 'id'));
  await guarded(`/admin/profissionais/${id}`, async () => {
    const db = await getDb();
    await db.tx(async (q) => {
      await q.query(`delete from weekly_hours where professional_id = $1`, [id]);
      for (let d = 0; d < 7; d++) {
        if (!b(form, `on_${d}`)) continue;
        const st = time.parse(s(form, `start_${d}`));
        const en = time.parse(s(form, `end_${d}`));
        const bs = s(form, `bstart_${d}`);
        const be = s(form, `bend_${d}`);
        if (st >= en) throw new BookingError('VALIDATION', 'O fim da jornada precisa ser depois do início.');
        if ((bs && !be) || (!bs && be)) throw new BookingError('VALIDATION', 'Preencha início e fim do intervalo.');
        if (bs && (bs <= st || be >= en || bs >= be)) throw new BookingError('VALIDATION', 'O intervalo precisa ficar dentro da jornada.');
        await q.query(
          `insert into weekly_hours (professional_id, weekday, start_time, end_time, break_start, break_end) values ($1,$2,$3,$4,$5,$6)`,
          [id, d, st, en, bs || null, be || null],
        );
      }
    });
    if (form.has('confirmHours')) await db.query(`update settings set hours_confirmed = true, updated_at = now()`);
    return 'Jornada salva.';
  });
}

export async function saveExceptionAction(form: FormData) {
  const id = uuid.parse(s(form, 'id'));
  await guarded(`/admin/profissionais/${id}`, async () => {
    const d = date.parse(s(form, 'date'));
    const closed = s(form, 'kind') !== 'special';
    const db = await getDb();
    await db.query(
      `insert into schedule_exceptions (professional_id, date, closed, start_time, end_time, note)
       values ($1, $2, $3, $4, $5, $6)
       on conflict (professional_id, date) do update set closed = excluded.closed, start_time = excluded.start_time,
         end_time = excluded.end_time, note = excluded.note`,
      [id, d, closed, closed ? null : time.parse(s(form, 'start')), closed ? null : time.parse(s(form, 'end')), s(form, 'note')],
    );
    return closed ? 'Folga registrada.' : 'Horário especial registrado.';
  });
}

export async function deleteExceptionAction(form: FormData) {
  const id = uuid.parse(s(form, 'id'));
  await guarded(`/admin/profissionais/${id}`, async () => {
    const db = await getDb();
    await db.query(`delete from schedule_exceptions where id = $1 and professional_id = $2`, [uuid.parse(s(form, 'exceptionId')), id]);
    return 'Exceção removida.';
  });
}

/* ------------------------------------------------------------ bloqueios */

export async function createBlockAction(form: FormData) {
  await guarded('/admin/bloqueios', async (actor) => {
    const d = date.parse(s(form, 'date'));
    const dEnd = s(form, 'dateEnd') ? date.parse(s(form, 'dateEnd')) : d;
    const st = s(form, 'allDay') === 'on' ? '00:00' : time.parse(s(form, 'start'));
    const en = s(form, 'allDay') === 'on' ? '23:59' : time.parse(s(form, 'end'));
    const startsAt = localToISO(d, st);
    const endsAt = localToISO(dEnd, en);
    if (endsAt <= startsAt) throw new BookingError('VALIDATION', 'O fim precisa ser depois do início.');
    const pro = s(form, 'professionalId');
    const db = await getDb();
    // não deixa bloquear por cima de reservas confirmadas sem aviso
    const [conflict] = await db.query<{ n: number }>(
      `select count(*)::int as n from booking_items i where i.active
         and ($3::uuid is null or i.professional_id = $3::uuid)
         and tstzrange(i.starts_at, i.ends_at) && tstzrange($1::timestamptz, $2::timestamptz)`,
      [startsAt, endsAt, pro || null],
    );
    if (conflict.n > 0 && !b(form, 'force')) {
      throw new BookingError('VALIDATION', `Há ${conflict.n} serviço(s) agendado(s) nesse período. Reagende-os ou marque "bloquear mesmo assim".`);
    }
    await db.query(
      `insert into time_blocks (professional_id, starts_at, ends_at, reason, created_by) values ($1, $2, $3, $4, $5)`,
      [pro || null, startsAt, endsAt, s(form, 'reason'), actor],
    );
    return 'Horário bloqueado.';
  });
}

export async function deleteBlockAction(form: FormData) {
  await guarded('/admin/bloqueios', async () => {
    const db = await getDb();
    await db.query(`delete from time_blocks where id = $1`, [uuid.parse(s(form, 'id'))]);
    return 'Bloqueio removido.';
  });
}

/* ------------------------------------------------------------ clientes */

export async function saveCustomerNotesAction(form: FormData) {
  const id = uuid.parse(s(form, 'id'));
  await guarded(`/admin/clientes/${id}`, async () => {
    const db = await getDb();
    const name = z.string().min(2).max(120).parse(s(form, 'name'));
    const email = s(form, 'email') || null;
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new BookingError('INVALID_EMAIL');
    await db.query(`update customers set name=$2, email=$3, admin_notes=$4, updated_at=now() where id=$1`, [id, name, email, s(form, 'notes').slice(0, 2000)]);
    return 'Cliente atualizada.';
  });
}

/* ------------------------------------------------------------ configurações */

export async function saveSettingsAction(form: FormData) {
  await guarded('/admin/configuracoes', async () => {
    const v = z
      .object({
        slot: z.coerce.number().int().min(5).max(120),
        notice: z.coerce.number().int().min(0).max(10080),
        buffer: z.coerce.number().int().min(0).max(120),
        window: z.coerce.number().int().min(1).max(365),
        cancelHours: z.coerce.number().int().min(0).max(720),
        policy: z.string().max(1000),
      })
      .parse({
        slot: s(form, 'slot'), notice: s(form, 'notice'), buffer: s(form, 'buffer'), window: s(form, 'window'),
        cancelHours: s(form, 'cancelHours'), policy: s(form, 'policy'),
      });
    const db = await getDb();
    const [cur] = await db.query<{ booking_enabled: boolean }>(`select booking_enabled from settings where id = 1`);
    if (b(form, 'enabled') && !cur.booking_enabled && !b(form, 'migrationConfirmed')) {
      throw new BookingError(
        'VALIDATION',
        'Antes de abrir a agenda online, confirme que os horários do sistema antigo foram cadastrados ou bloqueados aqui.',
      );
    }
    await db.query(
      `update settings set slot_interval_min=$1, min_notice_min=$2, buffer_min=$3, booking_window_days=$4,
         cancel_notice_hours=$5, cancellation_policy=$6, allow_client_cancel=$7, allow_client_reschedule=$8,
         booking_enabled=$9, updated_at=now() where id = 1`,
      [v.slot, v.notice, v.buffer, v.window, v.cancelHours, v.policy, b(form, 'allowCancel'), b(form, 'allowReschedule'), b(form, 'enabled')],
    );
    return 'Configurações salvas.';
  });
}
