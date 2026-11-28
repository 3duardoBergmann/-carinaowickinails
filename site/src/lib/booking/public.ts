import 'server-only';
import { getDb } from '@/lib/db';
import { getCustomerId } from '@/lib/auth/customer';
import { BookingError } from './errors';
import {
  customerCan, getBooking, getBookingByToken, getSettings, toPublicSettings, type BookingRow,
} from './engine';

/** Visão pública de um agendamento: sem IDs internos nem dados de terceiros. */
export async function publicView(b: BookingRow) {
  const db = await getDb();
  const settings = toPublicSettings(await getSettings(db));
  const can = customerCan(b, settings);
  return {
    id: b.id,
    code: b.code,
    status: b.status,
    name: b.contact_name.split(' ')[0],
    startsAt: b.starts_at.toISOString(),
    endsAt: b.ends_at.toISOString(),
    totalCents: b.total_cents,
    items: b.items.map((i) => ({
      serviceId: i.service_id,
      professionalId: i.professional_id,
      service: i.service_name,
      professional: i.professional_name,
      startsAt: i.starts_at.toISOString(),
      endsAt: i.ends_at.toISOString(),
      priceCents: i.price_cents,
      durationMin: i.duration_min,
    })),
    can: { cancel: can.cancel, reschedule: can.reschedule },
    policy: settings.cancellation_policy,
    noticeHours: settings.cancel_notice_hours,
  };
}

/** Resolve um agendamento pelo link secreto ou pela sessão verificada da cliente. */
export async function bookingForCustomer(ref: { token?: string; bookingId?: string }): Promise<BookingRow> {
  const db = await getDb();
  if (ref.token) {
    const b = await getBookingByToken(db, ref.token);
    if (!b) throw new BookingError('NOT_FOUND');
    return b;
  }
  if (ref.bookingId) {
    const cid = await getCustomerId();
    if (!cid) throw new BookingError('UNAUTHORIZED');
    const b = await getBooking(db, ref.bookingId);
    if (!b || b.customer_id !== cid) throw new BookingError('NOT_FOUND');
    return b;
  }
  throw new BookingError('NOT_FOUND');
}
