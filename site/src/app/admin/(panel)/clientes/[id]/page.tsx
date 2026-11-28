import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDb } from '@/lib/db';
import { listCustomerBookings } from '@/lib/booking/engine';
import { capitalize, fmtDate, fmtDateShort, fmtTime, money } from '@/lib/format';
import { formatPhone } from '@/lib/phone';
import { saveCustomerNotesAction } from '../../../actions';
import { Flash, type SP } from '../../Flash';
import styles from '../../../admin.module.css';

export const metadata: Metadata = { title: 'Cliente' };
const statusLabel: Record<string, string> = { confirmed: 'Confirmada', cancelled: 'Cancelada', completed: 'Concluída', no_show: 'Não veio' };

export default async function ClientePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = await getDb();
  const [c] = await db.query<{ id: string; name: string; phone: string; email: string | null; admin_notes: string; created_at: Date }>(
    `select id, name, phone, email, admin_notes, created_at from customers where id = $1`,
    [id],
  );
  if (!c) notFound();
  const bookings = await listCustomerBookings(db, id);
  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <p className={styles.sub}>
            <Link href="/admin/clientes">Clientes</Link> / {c.name}
          </p>
          <h1 className={styles.pageTitle}>{c.name}</h1>
          <p className={styles.sub}>
            {formatPhone(c.phone)} · cliente desde {fmtDate(c.created_at)}
          </p>
        </div>
        <div className={styles.actions}>
          <a className="btn btn-ghost" href={`https://wa.me/${c.phone}`} target="_blank" rel="noreferrer">
            WhatsApp
          </a>
          <Link className="btn btn-rose" href="/admin/reservas/nova">
            Nova reserva
          </Link>
        </div>
      </div>
      <Flash searchParams={searchParams} />
      <div className={styles.grid2}>
        <section className={styles.card}>
          <h2 className={styles.cardTitle}>Histórico de agendamentos</h2>
          {bookings.length === 0 ? (
            <p className={styles.muted}>Sem agendamentos.</p>
          ) : (
            <ul className={styles.timeline}>
              {bookings.map((b) => (
                <li key={b.id}>
                  <span className={styles.num}>
                    {capitalize(fmtDateShort(b.starts_at))} {fmtTime(b.starts_at)}
                  </span>
                  <span>
                    <Link href={`/admin/reservas/${b.id}`}>{b.items.map((i) => i.service_name).join(' + ')}</Link>{' '}
                    <span className={styles.pill} data-s={b.status}>
                      {statusLabel[b.status]}
                    </span>
                    <span className={styles.muted}> · {money(b.total_cents)}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className={styles.card}>
          <h2 className={styles.cardTitle}>Dados e anotações internas</h2>
          <form action={saveCustomerNotesAction} className={styles.form}>
            <input type="hidden" name="id" value={c.id} />
            <div className="field">
              <label htmlFor="cn">Nome</label>
              <input id="cn" name="name" className="input" defaultValue={c.name} required />
            </div>
            <div className="field">
              <label htmlFor="ce">E-mail</label>
              <input id="ce" name="email" type="email" className="input" defaultValue={c.email ?? ''} />
            </div>
            <div className="field">
              <label htmlFor="cnotes">Anotações (só a administração vê)</label>
              <textarea id="cnotes" name="notes" className="input" defaultValue={c.admin_notes} maxLength={2000} placeholder="Preferências de formato, cores, alergias informadas pela cliente…" />
            </div>
            <div>
              <button className="btn btn-rose btn-small">Salvar</button>
            </div>
          </form>
        </section>
      </div>
    </>
  );
}
