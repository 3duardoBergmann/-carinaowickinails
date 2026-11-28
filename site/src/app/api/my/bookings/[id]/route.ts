import { handle, assertSameOrigin } from '@/lib/http';
import { bookingForCustomer } from '@/lib/booking/public';
import { applyCustomerAction } from '@/lib/booking/customer-actions';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertSameOrigin(req);
    const { id } = await params;
    return applyCustomerAction(await bookingForCustomer({ bookingId: id }), await req.json());
  });
}
