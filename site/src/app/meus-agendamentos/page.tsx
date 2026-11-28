import type { Metadata } from 'next';
import { connection } from 'next/server';
import { getDb } from '@/lib/db';
import { getCustomerId, lookupAvailable } from '@/lib/auth/customer';
import { listCustomerBookings, getSettings } from '@/lib/booking/engine';
import { publicView } from '@/lib/booking/public';
import { SimplePage } from '@/components/layout/SimplePage';
import { MyBookings } from './MyBookings';
import type { PublicBooking } from '@/components/booking/types';

export const metadata: Metadata = { title: 'Meus agendamentos', robots: { index: false, follow: false } };

export default async function MeusAgendamentosPage() {
  await connection();
  const db = await getDb();
  const cid = await getCustomerId();
  const bookings = cid ? ((await Promise.all((await listCustomerBookings(db, cid)).map(publicView))) as PublicBooking[]) : null;
  const settings = await getSettings(db);
  return (
    <SimplePage
      title="Meus agendamentos"
      lede="Para proteger seus dados, enviamos um código de 6 números antes de mostrar suas reservas."
    >
      <MyBookings initial={bookings} available={lookupAvailable()} windowDays={settings.booking_window_days} />
    </SimplePage>
  );
}
