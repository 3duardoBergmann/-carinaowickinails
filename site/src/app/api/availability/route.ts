import { z } from 'zod';
import { getDb } from '@/lib/db';
import { handle } from '@/lib/http';
import { availabilitySchema } from '@/lib/booking/schemas';
import { getAvailableDays, getAvailableSlots } from '@/lib/booking/engine';
import { bookingForCustomer } from '@/lib/booking/public';
import { rateLimit, clientIp } from '@/lib/security/rate-limit';

const refSchema = z.object({ manageToken: z.string().max(64).optional(), bookingId: z.string().max(40).optional() });

/** Dias livres (from/to) ou horários livres (date) para uma sequência de serviços. Calculado no banco. */
export async function POST(req: Request) {
  return handle(async () => {
    await rateLimit(`availability:${await clientIp()}`, 240, 60);
    const body = await req.json();
    const input = availabilitySchema.parse(body);
    const ref = refSchema.parse(body);
    // ao reagendar, o próprio agendamento não conta como conflito
    const ignore = ref.manageToken || ref.bookingId
      ? (await bookingForCustomer({ token: ref.manageToken, bookingId: ref.bookingId })).id
      : undefined;
    const db = await getDb();
    if ('date' in input) return { slots: await getAvailableSlots(db, input.items, input.date, ignore) };
    return { days: await getAvailableDays(db, input.items, input.from, input.to, ignore) };
  });
}
