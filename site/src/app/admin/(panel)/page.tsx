import Link from 'next/link';
import { dashboardStats, agendaItems } from '@/lib/admin/queries';
import { addDaysISO, capitalize, fmtDateShort, fmtTime, localISODate, fmtDateLong } from '@/lib/format';
import styles from '../admin.module.css';

export default async function Dashboard() {
  const today = localISODate();
  const [stats, todayItems, nextItems] = await Promise.all([
    dashboardStats(today),
    agendaItems(today, addDaysISO(today, 1)),
    agendaItems(addDaysISO(today, 1), addDaysISO(today, 8)),
  ]);
  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1 className={styles.pageTitle}>Visão geral</h1>
          <p className={styles.sub}>{capitalize(fmtDateLong(new Date()))}</p>
        </div>
        <div className={styles.actions}>
          <Link className="btn btn-ghost" href="/admin/agenda">
            Abrir agenda
          </Link>
          <Link className="btn btn-rose" href="/admin/reservas/nova">
            Nova reserva
          </Link>
        </div>
      </div>

      <dl className={styles.stats}>
        <div className={styles.stat}>
          <dt>Atendimentos hoje</dt>
          <dd>{stats.today_count}</dd>
        </div>
        <div className={styles.stat}>
          <dt>Próximos 7 dias</dt>
          <dd>{stats.week_count}</dd>
        </div>
        <div className={styles.stat}>
          <dt>Reservas futuras</dt>
          <dd>{stats.upcoming_total}</dd>
        </div>
        <div className={styles.stat}>
          <dt>Novas reservas (7 dias)</dt>
          <dd>{stats.created_7d}</dd>
        </div>
        <div className={styles.stat}>
          <dt>Cancelamentos (30 dias)</dt>
          <dd>{stats.cancelled_30d}</dd>
        </div>
        <div className={styles.stat}>
          <dt>Clientes cadastradas</dt>
          <dd>{stats.customers}</dd>
        </div>
      </dl>

      <div className={styles.grid2}>
        <section className={styles.card} aria-labelledby="hoje">
          <h2 id="hoje" className={styles.cardTitle}>
            Hoje
          </h2>
          {todayItems.length === 0 ? (
            <p className={styles.muted}>Nenhum atendimento hoje.</p>
          ) : (
            <ItemsTable items={todayItems} withDate={false} />
          )}
        </section>
        <section className={styles.card} aria-labelledby="proximos">
          <h2 id="proximos" className={styles.cardTitle}>
            Próximos dias
          </h2>
          {nextItems.length === 0 ? <p className={styles.muted}>Nada agendado nos próximos 7 dias.</p> : <ItemsTable items={nextItems.slice(0, 12)} withDate />}
        </section>
      </div>

      <section className={styles.card} aria-labelledby="servicos-mais">
        <h2 id="servicos-mais" className={styles.cardTitle}>
          Serviços mais agendados (30 dias antes e depois de hoje)
        </h2>
        {stats.topServices.length === 0 ? (
          <p className={styles.muted}>Ainda sem dados.</p>
        ) : (
          <ul className={styles.timeline}>
            {stats.topServices.map((s) => (
              <li key={s.service_name}>
                <span className={styles.num}>{s.n}×</span>
                <span>{s.service_name}</span>
              </li>
            ))}
          </ul>
        )}
        <p className={styles.muted}>
          Valores de reservas são previstos, não recebidos: o pagamento acontece no atendimento e não é registrado aqui.
        </p>
      </section>
    </>
  );
}

function ItemsTable({ items, withDate }: { items: Awaited<ReturnType<typeof agendaItems>>; withDate: boolean }) {
  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th>{withDate ? 'Quando' : 'Hora'}</th>
            <th>Cliente</th>
            <th>Serviço</th>
          </tr>
        </thead>
        <tbody>
          {items.map((i) => (
            <tr key={i.item_id}>
              <td className={styles.num}>
                {withDate && `${capitalize(fmtDateShort(i.starts_at))} · `}
                {fmtTime(i.starts_at)}
              </td>
              <td>
                <Link href={`/admin/reservas/${i.booking_id}`}>{i.contact_name}</Link>
              </td>
              <td>
                {i.service_name}
                <div className={styles.muted}>{i.professional_name}</div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
