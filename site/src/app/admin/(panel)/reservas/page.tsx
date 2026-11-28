import type { Metadata } from 'next';
import Link from 'next/link';
import { getDb } from '@/lib/db';
import { capitalize, fmtDateShort, fmtTime, money, localToISO, localISODate } from '@/lib/format';
import { formatPhone } from '@/lib/phone';
import { Flash, type SP } from '../Flash';
import styles from '../../admin.module.css';

export const metadata: Metadata = { title: 'Reservas' };

const statusLabel: Record<string, string> = { confirmed: 'Confirmada', cancelled: 'Cancelada', completed: 'Concluída', no_show: 'Não veio' };

export default async function ReservasPage({ searchParams }: { searchParams: SP }) {
  const sp = (await searchParams) as Record<string, string | undefined>;
  const q = (sp.q ?? '').trim();
  const status = ['confirmed', 'cancelled', 'completed', 'no_show'].includes(sp.s ?? '') ? sp.s! : '';
  const when = sp.w === 'past' || sp.w === 'all' ? sp.w : 'future';
  const db = await getDb();
  const rows = await db.query<{
    id: string; code: string; status: string; contact_name: string; contact_phone: string; total_cents: number;
    source: string; starts_at: Date; services: string; created_at: Date;
  }>(
    `select b.id, b.code, b.status, b.contact_name, b.contact_phone, b.total_cents, b.source, b.created_at,
            min(i.starts_at) as starts_at, string_agg(i.service_name, ' + ' order by i.position) as services
       from bookings b join booking_items i on i.booking_id = b.id
      where ($1 = '' or b.contact_name ilike '%' || $1 || '%' or (length(regexp_replace($1, '\\D', '', 'g')) >= 4 and b.contact_phone like '%' || regexp_replace($1, '\\D', '', 'g') || '%') or b.code = upper($1))
        and ($2 = '' or b.status = $2)
      group by b.id
     having ($3 = 'all') or ($3 = 'future' and min(i.starts_at) >= $4::timestamptz) or ($3 = 'past' and min(i.starts_at) < $4::timestamptz)
      order by case when $3 = 'past' then null else min(i.starts_at) end asc nulls last, min(i.starts_at) desc
      limit 200`,
    [q, status, when, localToISO(localISODate(), '00:00')],
  );

  return (
    <>
      <div className={styles.pageHead}>
        <h1 className={styles.pageTitle}>Reservas</h1>
        <Link className="btn btn-rose" href="/admin/reservas/nova">
          Nova reserva
        </Link>
      </div>
      <Flash searchParams={searchParams} />
      <form className={`${styles.card} ${styles.row}`} role="search">
        <div className="field">
          <label htmlFor="q">Buscar</label>
          <input id="q" name="q" className="input" defaultValue={q} placeholder="Nome, celular ou código" />
        </div>
        <div className="field">
          <label htmlFor="w">Período</label>
          <select id="w" name="w" className={`input ${styles.select}`} defaultValue={when}>
            <option value="future">Próximas</option>
            <option value="past">Anteriores</option>
            <option value="all">Todas</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="s">Status</label>
          <select id="s" name="s" className={`input ${styles.select}`} defaultValue={status}>
            <option value="">Todos</option>
            {Object.entries(statusLabel).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <button className="btn btn-ghost">Filtrar</button>
      </form>

      <section className={styles.card}>
        {rows.length === 0 ? (
          <p className={styles.muted}>Nenhuma reserva encontrada.</p>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Quando</th>
                  <th>Cliente</th>
                  <th>Serviços</th>
                  <th>Valor</th>
                  <th>Status</th>
                  <th>Código</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className={styles.num}>
                      {capitalize(fmtDateShort(r.starts_at))} · {fmtTime(r.starts_at)}
                    </td>
                    <td>
                      <Link href={`/admin/reservas/${r.id}`}>{r.contact_name}</Link>
                      <div className={styles.muted}>{formatPhone(r.contact_phone)}</div>
                    </td>
                    <td>
                      {r.services}
                      {r.source !== 'site' && <div className={styles.muted}>{r.source === 'import' ? 'Importada' : 'Cadastro manual'}</div>}
                    </td>
                    <td className={styles.num}>{money(r.total_cents)}</td>
                    <td>
                      <span className={styles.pill} data-s={r.status}>
                        {statusLabel[r.status]}
                      </span>
                    </td>
                    <td className={styles.num}>{r.code}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
