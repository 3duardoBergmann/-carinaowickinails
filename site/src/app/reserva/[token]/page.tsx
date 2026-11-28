import type { Metadata } from 'next';
import { connection } from 'next/server';
import { notFound } from 'next/navigation';
import { getDb } from '@/lib/db';
import { getBookingByToken, getSettings } from '@/lib/booking/engine';
import { publicView } from '@/lib/booking/public';
import { SimplePage } from '@/components/layout/SimplePage';
import { ManageBooking } from '@/components/booking/ManageBooking';
import type { PublicBooking } from '@/components/booking/types';

export const metadata: Metadata = { title: 'Sua reserva', robots: { index: false, follow: false } };

export default async function ReservaPage({ params }: { params: Promise<{ token: string }> }) {
  await connection();
  const { token } = await params;
  const db = await getDb();
  const b = await getBookingByToken(db, token);
  if (!b) notFound();
  const view = (await publicView(b)) as PublicBooking;
  const settings = await getSettings(db);
  return (
    <SimplePage title={`Olá, ${view.name}`} lede="Este é o link da sua reserva. Guarde-o para consultar, reagendar ou cancelar.">
      <ManageBooking
        initial={view}
        actionUrl={`/api/manage/${token}`}
        availabilityRef={{ manageToken: token }}
        icsUrl={`/api/manage/${token}/ics`}
        windowDays={settings.booking_window_days}
      />
    </SimplePage>
  );
}
