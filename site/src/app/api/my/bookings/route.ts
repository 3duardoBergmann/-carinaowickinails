import { getDb } from '@/lib/db';
import { handle } from '@/lib/http';
import { getCustomerId, logoutCustomer } from '@/lib/auth/customer';
import { listCustomerBookings } from '@/lib/booking/engine';
import { publicView } from '@/lib/booking/public';
import { BookingError } from '@/lib/booking/errors';

export async function GET() {
  return handle(async () => {
    const cid = await getCustomerId();
    if (!cid) throw new BookingError('UNAUTHORIZED');
    const db = await getDb();
    const rows = await listCustomerBookings(db, cid);
    return { bookings: await Promise.all(rows.map(publicView)) };
  });
}

export async function DELETE() {
  return handle(async () => {
    await logoutCustomer();
    return { ok: true };
  });
}
