import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDb } from '@/lib/db';
import { getBooking } from '@/lib/booking/engine';
import { professionalsList } from '@/lib/admin/queries';
import { capitalize, duration, fmtDate, fmtDateLong, fmtTime, localISODate, localTime, money } from '@/lib/format';
import { formatPhone } from '@/lib/phone';
import { bookingStatusAction, rescheduleAction, updateItemAction } from '../../../actions';
import { Flash, type SP } from '../../Flash';
import styles from '../../../admin.module.css';

export const metadata: Metadata = { title: 'Reserva' };

const statusLabel: Record<string, string> = { confirmed: 'Confirmada', cancelled: 'Cancelada', completed: 'Concluída', no_show: 'Não compareceu' };
const actionLabel: Record<string, string> = {
  created: 'Reserva criada',
  cancelled: 'Cancelada',
  rescheduled: 'Reagendada',
  item_updated: 'Serviço alterado',
  status: 'Status alterado',
};

export default async function ReservaDetalhe({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const { id } = await params;
  const db = await getDb();
  const b = await getBooking(db, id);
  if (!b) notFound();
  const [events, pros] = await Promise.all([
    db.query<{ at: Date; actor: string; action: string; details: Record<string, unknown> }>(
      `select at, actor, action, details from booking_events where booking_id = $1 order by at desc`,
      [id],
    ),
    professionalsList(true),
  ]);
  const confirmed = b.status === 'confirmed';
  const wa = `https://wa.me/${b.contact_phone}`;

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <p className={styles.sub}>
            <Link href="/admin/reservas">Reservas</Link> / {b.code}
          </p>
          <h1 className={styles.pageTitle}>{b.contact_name}</h1>
          <p className={styles.sub}>
            {capitalize(fmtDateLong(b.starts_at))}, {fmtTime(b.starts_at)} às {fmtTime(b.ends_at)}
          </p>
        </div>
        <span className={styles.pill} data-s={b.status}>
          {statusLabel[b.status]}
        </span>
      </div>
      <Flash searchParams={searchParams} />

      <div className={styles.grid2}>
        <section className={styles.card}>
          <h2 className={styles.cardTitle}>Serviços</h2>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Horário</th>
                  <th>Serviço</th>
                  <th>Valor registrado</th>
                </tr>
              </thead>
              <tbody>
                {b.items.map((i) => (
                  <tr key={i.id}>
                    <td className={styles.num}>
                      {fmtTime(i.starts_at)}–{fmtTime(i.ends_at)}
                    </td>
                    <td>
                      {i.service_name}
                      <div className={styles.muted}>
                        {i.professional_name} · {duration(i.duration_min)}
                      </div>
                      {confirmed && (
                        <details className={styles.details}>
                          <summary>Alterar este serviço</summary>
                          <form action={updateItemAction} className={styles.form}>
                            <input type="hidden" name="bookingId" value={b.id} />
                            <input type="hidden" name="itemId" value={i.id} />
                            <div className={styles.row}>
                              <div className="field">
                                <label htmlFor={`d-${i.id}`}>Data</label>
                                <input id={`d-${i.id}`} name="date" type="date" className="input" defaultValue={localISODate(i.starts_at)} required />
                              </div>
                              <div className="field">
                                <label htmlFor={`t-${i.id}`}>Hora</label>
                                <input id={`t-${i.id}`} name="time" type="time" step={300} className="input" defaultValue={localTime(i.starts_at)} required />
                              </div>
                              <div className="field">
                                <label htmlFor={`p-${i.id}`}>Profissional</label>
                                <select id={`p-${i.id}`} name="professionalId" className={`input ${styles.select}`} defaultValue={i.professional_id}>
                                  {pros.map((p) => (
                                    <option key={p.id} value={p.id}>
                                      {p.name}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>
                            <label className={styles.check}>
                              <input type="checkbox" name="skipHours" /> Permitir fora da jornada
                            </label>
                            <button className="btn btn-ghost btn-small">Salvar alteração</button>
                          </form>
                        </details>
                      )}
                    </td>
                    <td className={styles.num}>{money(i.price_cents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            Total registrado: <strong className={styles.num}>{money(b.total_cents)}</strong>{' '}
            <span className={styles.muted}>(pagamento no atendimento, não controlado aqui)</span>
          </p>
        </section>

        <section className={styles.card}>
          <h2 className={styles.cardTitle}>Cliente</h2>
          <p>
            <Link href={`/admin/clientes/${b.customer_id}`}>{b.contact_name}</Link>
            <br />
            <span className={styles.num}>{formatPhone(b.contact_phone)}</span>
            {b.contact_email && (
              <>
                <br />
                {b.contact_email}
              </>
            )}
          </p>
          {b.customer_notes && (
            <p>
              <strong>Observação da cliente:</strong> {b.customer_notes}
            </p>
          )}
          <div className={styles.actions}>
            <a className="btn btn-ghost btn-small" href={wa} target="_blank" rel="noreferrer">
              Abrir WhatsApp
            </a>
          </div>
          <p className={styles.muted}>
            Criada em {fmtDate(b.created_at)} · origem: {b.source === 'site' ? 'site' : b.source === 'import' ? 'importação' : 'cadastro manual'}
          </p>
        </section>
      </div>

      {confirmed && (
        <div className={styles.grid2}>
          <section className={styles.card}>
            <h2 className={styles.cardTitle}>Reagendar tudo</h2>
            <p className={styles.muted}>Move todos os serviços mantendo a sequência. A disponibilidade é conferida.</p>
            <form action={rescheduleAction} className={styles.form}>
              <input type="hidden" name="id" value={b.id} />
              <div className={styles.row}>
                <div className="field">
                  <label htmlFor="rd">Nova data</label>
                  <input id="rd" name="date" type="date" className="input" defaultValue={localISODate(b.starts_at)} required />
                </div>
                <div className="field">
                  <label htmlFor="rt">Novo horário</label>
                  <input id="rt" name="time" type="time" step={300} className="input" defaultValue={localTime(b.starts_at)} required />
                </div>
              </div>
              <label className={styles.check}>
                <input type="checkbox" name="skipHours" /> Permitir fora da jornada
              </label>
              <button className="btn btn-rose">Reagendar</button>
            </form>
          </section>
          <section className={styles.card}>
            <h2 className={styles.cardTitle}>Status</h2>
            <div className={styles.actions}>
              <form action={bookingStatusAction}>
                <input type="hidden" name="id" value={b.id} />
                <input type="hidden" name="status" value="completed" />
                <button className="btn btn-ghost btn-small">Marcar como concluída</button>
              </form>
              <form action={bookingStatusAction}>
                <input type="hidden" name="id" value={b.id} />
                <input type="hidden" name="status" value="no_show" />
                <button className="btn btn-ghost btn-small">Não compareceu</button>
              </form>
            </div>
            <form action={bookingStatusAction} className={styles.form}>
              <input type="hidden" name="id" value={b.id} />
              <input type="hidden" name="status" value="cancelled" />
              <div className="field">
                <label htmlFor="reason">Motivo do cancelamento (opcional)</label>
                <input id="reason" name="reason" className="input" maxLength={200} />
              </div>
              <button className={`btn ${styles.dangerBtn}`}>Cancelar reserva</button>
            </form>
          </section>
        </div>
      )}
      {!confirmed && (
        <section className={styles.card}>
          <form action={bookingStatusAction} className={styles.actions}>
            <input type="hidden" name="id" value={b.id} />
            <input type="hidden" name="status" value="confirmed" />
            <button className="btn btn-ghost">Reativar como confirmada</button>
            <span className={styles.muted}>Só funciona se o horário continuar livre.</span>
          </form>
        </section>
      )}

      <section className={styles.card}>
        <h2 className={styles.cardTitle}>Histórico</h2>
        <ul className={styles.timeline}>
          {events.map((e, i) => (
            <li key={i}>
              <span className={styles.num}>
                {fmtDate(e.at)} {fmtTime(e.at)}
              </span>
              <span>
                {actionLabel[e.action] ?? e.action} <span className={styles.muted}>por {e.actor}</span>
                {e.action === 'cancelled' && typeof e.details?.reason === 'string' && <span className={styles.muted}> · {e.details.reason}</span>}
                {e.action === 'rescheduled' && typeof e.details?.new_start === 'string' && (
                  <span className={styles.muted}> · novo início {fmtDate(e.details.new_start)} {fmtTime(e.details.new_start)}</span>
                )}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
