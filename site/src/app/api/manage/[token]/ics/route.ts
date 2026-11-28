import { bookingForCustomer } from '@/lib/booking/public';
import { fail } from '@/lib/http';
import { business } from '@/content/business';

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const esc = (s: string) => s.replace(/[\\;,]/g, (m) => `\\${m}`).replace(/\n/g, '\\n');

/** Arquivo de calendário (.ics) para a cliente salvar o horário. */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await params;
    const b = await bookingForCustomer({ token });
    const summary = `${business.shortName} — ${b.items.map((i) => i.service_name).join(' + ')}`;
    const ics = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Carina Owicki Nails//Agenda//PT-BR', 'BEGIN:VEVENT',
      `UID:${b.id}@carinaowicki`, `DTSTAMP:${stamp(new Date())}`,
      `DTSTART:${stamp(b.starts_at)}`, `DTEND:${stamp(b.ends_at)}`,
      `SUMMARY:${esc(summary)}`,
      `LOCATION:${esc(`${business.address.street}, ${business.address.city} - ${business.address.state}`)}`,
      `DESCRIPTION:${esc(`Código ${b.code}`)}`,
      'END:VEVENT', 'END:VCALENDAR',
    ].join('\r\n');
    return new Response(ics, {
      headers: {
        'Content-Type': 'text/calendar; charset=utf-8',
        'Content-Disposition': `attachment; filename="agendamento-${b.code}.ics"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (e) {
    return fail(e);
  }
}
