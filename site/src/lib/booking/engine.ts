/**
 * Motor de agendamento. Recebe a conexão por parâmetro para poder ser
 * testado contra um PostgreSQL isolado (PGlite em memória).
 * Todas as decisões de disponibilidade acontecem no banco (funções SQL).
 */
import { createHash, randomBytes } from 'node:crypto';
import type { Queryable } from '../db/driver';
import { BookingError, fromDbError } from './errors';

export type ChainItem = { serviceId: string; professionalId: string };

export type Service = {
  id: string;
  name: string;
  description: string;
  category: string;
  price_cents: number;
  duration_min: number;
  active: boolean;
  sort: number;
  professional_ids: string[];
};

export type Professional = { id: string; name: string; photo_url: string | null; bio: string; active: boolean; sort: number };

export type PublicSettings = {
  booking_enabled: boolean;
  slot_interval_min: number;
  min_notice_min: number;
  booking_window_days: number;
  cancel_notice_hours: number;
  allow_client_cancel: boolean;
  allow_client_reschedule: boolean;
  cancellation_policy: string;
  timezone: string;
};

export type Settings = PublicSettings & {
  business_name: string;
  buffer_min: number;
  hours_confirmed: boolean;
  updated_at: string;
};

export type BookingItemRow = {
  id: string;
  service_id: string;
  professional_id: string;
  professional_name: string;
  service_name: string;
  duration_min: number;
  price_cents: number;
  starts_at: Date;
  ends_at: Date;
  position: number;
  active: boolean;
};

export type BookingRow = {
  id: string;
  code: string;
  customer_id: string;
  contact_name: string;
  contact_phone: string;
  contact_email: string | null;
  status: 'confirmed' | 'cancelled' | 'completed' | 'no_show';
  total_cents: number;
  customer_notes: string;
  source: string;
  created_at: Date;
  updated_at: Date;
  cancelled_at: Date | null;
  cancel_reason: string | null;
  starts_at: Date;
  ends_at: Date;
  items: BookingItemRow[];
};

const chainJson = (items: ChainItem[]) =>
  JSON.stringify(items.map((i) => ({ service_id: i.serviceId, professional_id: i.professionalId })));

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function assertChain(items: ChainItem[]) {
  if (!Array.isArray(items) || items.length === 0 || items.length > 8) throw new BookingError('INVALID_ITEMS');
  for (const i of items) {
    if (!UUID.test(i.serviceId) || !UUID.test(i.professionalId)) throw new BookingError('INVALID_ITEMS');
  }
}

async function wrap<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    throw fromDbError(e);
  }
}

// ------------------------------------------------------------------ catálogo

export async function getSettings(q: Queryable): Promise<Settings> {
  const [s] = await q.query<Settings>(`select *, updated_at::text from settings where id = 1`);
  return s;
}

export function toPublicSettings(s: Settings): PublicSettings {
  return {
    booking_enabled: s.booking_enabled,
    slot_interval_min: s.slot_interval_min,
    min_notice_min: s.min_notice_min,
    booking_window_days: s.booking_window_days,
    cancel_notice_hours: s.cancel_notice_hours,
    allow_client_cancel: s.allow_client_cancel,
    allow_client_reschedule: s.allow_client_reschedule,
    cancellation_policy: s.cancellation_policy,
    timezone: s.timezone,
  };
}

export async function getCatalog(q: Queryable, opts: { includeInactive?: boolean } = {}) {
  const services = await q.query<Service>(
    `select s.id, s.name, s.description, s.category, s.price_cents, s.duration_min, s.active, s.sort,
            coalesce(array_agg(ps.professional_id::text) filter (where ps.professional_id is not null and ($1 or p.active)), '{}') as professional_ids
       from services s
       left join professional_services ps on ps.service_id = s.id
       left join professionals p on p.id = ps.professional_id
      where $1 or s.active
      group by s.id
      order by s.sort, s.name`,
    [!!opts.includeInactive],
  );
  const professionals = await q.query<Professional>(
    `select id, name, photo_url, bio, active, sort from professionals where $1 or active order by sort, name`,
    [!!opts.includeInactive],
  );
  return { services, professionals };
}

// ------------------------------------------------------------ disponibilidade

export async function getAvailableDays(q: Queryable, items: ChainItem[], from: string, to: string, ignoreBooking?: string) {
  assertChain(items);
  return wrap(async () => {
    const rows = await q.query<{ d: string }>(
      `select d::text as d from available_days($1::date, $2::date, $3::jsonb, $4::uuid) d`,
      [from, to, chainJson(items), ignoreBooking ?? null],
    );
    return rows.map((r) => r.d);
  });
}

export async function getAvailableSlots(q: Queryable, items: ChainItem[], date: string, ignoreBooking?: string) {
  assertChain(items);
  return wrap(async () => {
    const rows = await q.query<{ s: Date }>(
      `select s from available_slots($1::date, $2::jsonb, $3::uuid) s order by s`,
      [date, chainJson(items), ignoreBooking ?? null],
    );
    return rows.map((r) => new Date(r.s).toISOString());
  });
}

/** Distribui os serviços em sequência a partir do horário inicial escolhido. */
export async function planChain(q: Queryable, items: ChainItem[], startISO: string) {
  assertChain(items);
  return wrap(async () => {
    const rows = await q.query<{
      pos: number; service_id: string; professional_id: string; service_name: string;
      duration_min: number; price_cents: number; offset_min: number;
    }>(`select * from resolve_chain($1::jsonb) order by pos`, [chainJson(items)]);
    const start = new Date(startISO).getTime();
    if (Number.isNaN(start)) throw new BookingError('SLOT_UNAVAILABLE');
    return rows.map((r) => ({
      ...r,
      starts_at: new Date(start + r.offset_min * 60_000).toISOString(),
      ends_at: new Date(start + (r.offset_min + r.duration_min) * 60_000).toISOString(),
    }));
  });
}

// ------------------------------------------------------------------- reservas

export type CreateBookingInput = {
  items: ChainItem[];
  startsAt: string;
  customer: { name: string; phone: string; email?: string | null };
  notes?: string;
  idempotencyKey?: string;
  admin?: boolean;
  skipHours?: boolean;
  source?: 'site' | 'admin' | 'import';
  actor?: string;
  /** itens com horários individuais (uso administrativo / importação) */
  explicitItems?: { serviceId: string; professionalId: string; startsAt: string }[];
};

export const hashToken = (t: string) => createHash('sha256').update(t).digest('hex');

export async function createBooking(q: Queryable, input: CreateBookingInput) {
  const manageToken = randomBytes(24).toString('base64url');
  const items = input.explicitItems
    ? input.explicitItems.map((i) => ({ service_id: i.serviceId, professional_id: i.professionalId, starts_at: i.startsAt }))
    : (await planChain(q, input.items, input.startsAt)).map((r) => ({
        service_id: r.service_id,
        professional_id: r.professional_id,
        starts_at: r.starts_at,
      }));

  const payload = {
    idempotency_key: input.idempotencyKey ?? null,
    manage_token_hash: hashToken(manageToken),
    source: input.source ?? (input.admin ? 'admin' : 'site'),
    actor: input.actor ?? 'cliente',
    admin: !!input.admin,
    skip_hours: !!input.skipHours,
    notes: input.notes ?? '',
    customer: input.customer,
    items,
  };
  return wrap(async () => {
    const [r] = await q.query<{ result: { id: string; code: string; duplicate: boolean } }>(
      `select create_booking($1::jsonb) as result`,
      [JSON.stringify(payload)],
    );
    const result = typeof r.result === 'string' ? JSON.parse(r.result) : r.result;
    // em uma repetição, o link de gestão original continua valendo; não emitimos outro
    return { ...result, manageToken: result.duplicate ? null : manageToken } as {
      id: string; code: string; duplicate: boolean; manageToken: string | null;
    };
  });
}

const bookingSelect = `
  select b.*,
         (select min(starts_at) from booking_items where booking_id = b.id) as starts_at,
         (select max(ends_at) from booking_items where booking_id = b.id) as ends_at,
         coalesce((
           select json_agg(json_build_object(
             'id', i.id, 'service_id', i.service_id, 'professional_id', i.professional_id,
             'professional_name', p.name, 'service_name', i.service_name, 'duration_min', i.duration_min,
             'price_cents', i.price_cents, 'starts_at', i.starts_at, 'ends_at', i.ends_at,
             'position', i.position, 'active', i.active) order by i.position)
           from booking_items i join professionals p on p.id = i.professional_id
           where i.booking_id = b.id), '[]'::json) as items
    from bookings b`;

function hydrate(row: BookingRow): BookingRow {
  const items = (typeof row.items === 'string' ? JSON.parse(row.items) : row.items) as BookingItemRow[];
  return {
    ...row,
    items: items.map((i) => ({ ...i, starts_at: new Date(i.starts_at), ends_at: new Date(i.ends_at) })),
  };
}

export async function getBooking(q: Queryable, id: string): Promise<BookingRow | null> {
  if (!UUID.test(id)) return null;
  const [row] = await q.query<BookingRow>(`${bookingSelect} where b.id = $1`, [id]);
  return row ? hydrate(row) : null;
}

export async function getBookingByToken(q: Queryable, token: string): Promise<BookingRow | null> {
  if (!token || token.length < 20 || token.length > 64) return null;
  const [row] = await q.query<BookingRow>(`${bookingSelect} where b.manage_token_hash = $1`, [hashToken(token)]);
  return row ? hydrate(row) : null;
}

export async function listCustomerBookings(q: Queryable, customerId: string): Promise<BookingRow[]> {
  const rows = await q.query<BookingRow>(
    `${bookingSelect} where b.customer_id = $1 order by (select min(starts_at) from booking_items where booking_id = b.id) desc limit 50`,
    [customerId],
  );
  return rows.map(hydrate);
}

export async function cancelBooking(q: Queryable, id: string, actor: string, reason?: string) {
  return wrap(() => q.query(`select cancel_booking($1::uuid, $2, $3)`, [id, actor, reason ?? null]));
}

export async function rescheduleBooking(
  q: Queryable, id: string, newStart: string, actor: string, opts: { admin?: boolean; skipHours?: boolean } = {},
) {
  return wrap(() =>
    q.query(`select reschedule_booking($1::uuid, $2::timestamptz, $3, $4, $5)`, [
      id, newStart, actor, !!opts.admin, !!opts.skipHours,
    ]),
  );
}

export async function updateBookingItem(
  q: Queryable, itemId: string, startsAt: string, professionalId: string, actor: string, skipHours = false,
) {
  return wrap(() =>
    q.query(`select update_booking_item($1::uuid, $2::timestamptz, $3::uuid, $4, $5)`, [
      itemId, startsAt, professionalId, actor, skipHours,
    ]),
  );
}

export async function setBookingStatus(q: Queryable, id: string, status: 'confirmed' | 'completed' | 'no_show', actor: string) {
  return wrap(() => q.query(`select set_booking_status($1::uuid, $2, $3)`, [id, status, actor]));
}

/** Regras da administradora para alterações feitas pela própria cliente. */
export function customerCan(b: BookingRow, s: PublicSettings, now = new Date()) {
  const hoursLeft = (b.starts_at.getTime() - now.getTime()) / 3_600_000;
  const open = b.status === 'confirmed' && hoursLeft >= s.cancel_notice_hours;
  return {
    cancel: open && s.allow_client_cancel,
    reschedule: open && s.allow_client_reschedule,
    hoursLeft,
  };
}

export function chainOf(b: BookingRow): ChainItem[] {
  return b.items.map((i) => ({ serviceId: i.service_id, professionalId: i.professional_id }));
}
