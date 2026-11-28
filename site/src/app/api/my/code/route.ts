import { handle, assertSameOrigin } from '@/lib/http';
import { otpRequestSchema } from '@/lib/booking/schemas';
import { requestCode, lookupAvailable } from '@/lib/auth/customer';
import { BookingError } from '@/lib/booking/errors';

export async function POST(req: Request) {
  return handle(async () => {
    assertSameOrigin(req);
    if (!lookupAvailable()) {
      throw new BookingError('POLICY', 'A consulta por código ainda não está disponível. Use o link recebido na confirmação.');
    }
    const { phone } = otpRequestSchema.parse(await req.json());
    await requestCode(phone);
    return { sent: true };
  });
}
