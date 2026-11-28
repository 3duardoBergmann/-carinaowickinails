import { handle, assertSameOrigin } from '@/lib/http';
import { bookingForCustomer, publicView } from '@/lib/booking/public';
import { applyCustomerAction } from '@/lib/booking/customer-actions';
import { rateLimit, clientIp } from '@/lib/security/rate-limit';

type Ctx = { params: Promise<{ token: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  return handle(async () => {
    await rateLimit(`manage:${await clientIp()}`, 60, 60);
    const { token } = await params;
    return publicView(await bookingForCustomer({ token }));
  });
}

export async function POST(req: Request, { params }: Ctx) {
  return handle(async () => {
    assertSameOrigin(req);
    await rateLimit(`manage-post:${await clientIp()}`, 20, 60 * 10);
    const { token } = await params;
    return applyCustomerAction(await bookingForCustomer({ token }), await req.json());
  });
}
