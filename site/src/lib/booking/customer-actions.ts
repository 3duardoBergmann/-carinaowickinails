import 'server-only';
import { getDb } from '@/lib/db';
import { BookingError } from './errors';
import {
  cancelBooking, customerCan, getBooking, getSettings, rescheduleBooking, toPublicSettings, type BookingRow,
} from './engine';
import { manageActionSchema } from './schemas';
import { publicView } from './public';

/** Cancelamento/reagendamento pela cliente, respeitando as regras configuradas no painel. */
export async function applyCustomerAction(b: BookingRow, body: unknown) {
  const action = manageActionSchema.parse(body);
  const db = await getDb();
  const settings = toPublicSettings(await getSettings(db));
  const can = customerCan(b, settings);
  if (action.action === 'cancel') {
    if (!can.cancel) throw new BookingError('POLICY');
    await cancelBooking(db, b.id, 'cliente', action.reason || 'cancelado pela cliente');
  } else {
    if (!can.reschedule) throw new BookingError('POLICY');
    await rescheduleBooking(db, b.id, action.startsAt, 'cliente');
  }
  const updated = await getBooking(db, b.id);
  return publicView(updated!);
}
