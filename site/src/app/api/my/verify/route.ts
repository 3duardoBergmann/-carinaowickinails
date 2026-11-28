import { handle, assertSameOrigin } from '@/lib/http';
import { otpVerifySchema } from '@/lib/booking/schemas';
import { verifyCode } from '@/lib/auth/customer';

export async function POST(req: Request) {
  return handle(async () => {
    assertSameOrigin(req);
    const { phone, code } = otpVerifySchema.parse(await req.json());
    await verifyCode(phone, code);
    return { ok: true };
  });
}
