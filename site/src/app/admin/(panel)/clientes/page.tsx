import type { Metadata } from 'next';
import Link from 'next/link';
import { getDb } from '@/lib/db';
import { fmtDate } from '@/lib/format';
import { formatPhone } from '@/lib/phone';
import styles from '../../admin.module.css';

export const metadata: Metadata = { title: 'Clientes' };

export default async function ClientesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = ((await searchParams).q ?? '').trim();
  const db = await getDb();
  const rows = await db.query<{ id: string; name: string; phone: string; email: string | null; bookings: number; last_visit: Date | null; next_visit: Date | null }>(
    `select c.id, c.name, c.phone, c.email,
            count(distinct b.id)::int as bookings,
            max(i.starts_at) filter (where i.starts_at < now() and b.status <> 'cancelled') as last_visit,
            min(i.starts_at) filter (where i.starts_at >= now() and b.status = 'confirmed') as next_visit
       from customers c
       left join bookings b on b.customer_id = c.id
       left join booking_items i on i.booking_id = b.id
      where $1 = '' or c.name ilike '%' || $1 || '%'
         or (length(regexp_replace($1, '\\D', '', 'g')) >= 4 and c.phone like '%' || regexp_replace($1, '\\D', '', 'g') || '%')
      group by c.id order by c.name limit 300`,
    [q],
  );
  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1 className={styles.pageTitle}>Clientes</h1>
          <p className={styles.sub}>Dados usados só para o atendimento. Não compartilhe fora do estúdio.</p>
        </div>
      </div>
      <form className={`${styles.card} ${styles.row}`} role="search">
        <div className="field">
          <label htmlFor="q">Buscar por nome ou celular</label>
          <input id="q" name="q" className="input" defaultValue={q} />
        </div>
        <button className="btn btn-ghost">Buscar</button>
      </form>
      <section className={styles.card}>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Nome</th>
                <th>Celular</th>
                <th>Reservas</th>
                <th>Última visita</th>
                <th>Próxima</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id}>
                  <td>
                    <Link href={`/admin/clientes/${c.id}`}>{c.name}</Link>
                  </td>
                  <td className={styles.num}>{formatPhone(c.phone)}</td>
                  <td className={styles.num}>{c.bookings}</td>
                  <td className={styles.num}>{c.last_visit ? fmtDate(c.last_visit) : '—'}</td>
                  <td className={styles.num}>{c.next_visit ? fmtDate(c.next_visit) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 && <p className={styles.muted}>Nenhuma cliente encontrada.</p>}
        </div>
      </section>
    </>
  );
}
