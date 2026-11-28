import { getDb } from '@/lib/db';
import { handle, assertSameOrigin } from '@/lib/http';
import { createBookingSchema } from '@/lib/booking/schemas';
import { createBooking, getBooking } from '@/lib/booking/engine';
import { BookingError } from '@/lib/booking/errors';
import { publicView } from '@/lib/booking/public';
import { rateLimit, clientIp } from '@/lib/security/rate-limit';

/**
 * Cria a reserva. Valores, durações e horários de cada serviço são definidos
 * pelo banco; do navegador vêm apenas as escolhas e o horário inicial.
 */
export async function POST(req: Request) {
  return handle(async () => {
    assertSameOrigin(req);
    const ip = await clientIp();
    await rateLimit(`booking:ip:${ip}`, 12, 60 * 60);
    const input = createBookingSchema.parse(await req.json());
    if (input.website) throw new BookingError('VALIDATION');
    await rateLimit(`booking:phone:${input.customer.phone}`, 6, 60 * 60);

    const db = await getDb();
    const result = await createBooking(db, {
      items: input.items,
      startsAt: input.startsAt,
      customer: input.customer,
      notes: input.notes,
      idempotencyKey: input.idempotencyKey,
      source: 'site',
      actor: 'cliente (site)',
    });
    const booking = await getBooking(db, result.id);
    if (!booking) throw new BookingError('INTERNAL');
    return { booking: await publicView(booking), manageToken: result.manageToken, duplicate: result.duplicate };
  });
}
