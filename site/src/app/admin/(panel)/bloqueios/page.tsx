import type { Metadata } from 'next';
import { getDb } from '@/lib/db';
import { professionalsList } from '@/lib/admin/queries';
import { capitalize, fmtDateShort, fmtTime, localISODate } from '@/lib/format';
import { createBlockAction, deleteBlockAction } from '../../actions';
import { Flash, type SP } from '../Flash';
import styles from '../../admin.module.css';

export const metadata: Metadata = { title: 'Bloqueios' };

export default async function BloqueiosPage({ searchParams }: { searchParams: SP }) {
  const db = await getDb();
  const [pros, blocks] = await Promise.all([
    professionalsList(false),
    db.query<{ id: string; starts_at: Date; ends_at: Date; reason: string; professional_name: string | null }>(
      `select t.id, t.starts_at, t.ends_at, t.reason, p.name as professional_name
         from time_blocks t left join professionals p on p.id = t.professional_id
        where t.ends_at >= now() order by t.starts_at limit 300`,
    ),
  ]);
  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1 className={styles.pageTitle}>Bloqueios de horário</h1>
          <p className={styles.sub}>Compromissos, cursos, férias ou horários já ocupados fora do site.</p>
        </div>
      </div>
      <Flash searchParams={searchParams} />
      <div className={styles.grid2}>
        <section className={styles.card}>
          <h2 className={styles.cardTitle}>Novo bloqueio</h2>
          <form action={createBlockAction} className={styles.form}>
            <div className={styles.row}>
              <div className="field">
                <label htmlFor="bd">Data inicial</label>
                <input id="bd" type="date" name="date" className="input" defaultValue={localISODate()} required />
              </div>
              <div className="field">
                <label htmlFor="bde">Data final (opcional)</label>
                <input id="bde" type="date" name="dateEnd" className="input" />
              </div>
            </div>
            <div className={styles.row}>
              <div className="field">
                <label htmlFor="bs">Das</label>
                <input id="bs" type="time" step={300} name="start" className="input" defaultValue="12:00" />
              </div>
              <div className="field">
                <label htmlFor="be">Até</label>
                <input id="be" type="time" step={300} name="end" className="input" defaultValue="13:00" />
              </div>
            </div>
            <label className={styles.check}>
              <input type="checkbox" name="allDay" /> Dia(s) inteiro(s)
            </label>
            <div className="field">
              <label htmlFor="bp">Profissional</label>
              <select id="bp" name="professionalId" className={`input ${styles.select}`}>
                <option value="">Todas</option>
                {pros.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="br">Motivo (opcional, só aparece no painel)</label>
              <input id="br" name="reason" className="input" maxLength={120} />
            </div>
            <label className={styles.check}>
              <input type="checkbox" name="force" /> Bloquear mesmo se houver reservas no período
            </label>
            <div>
              <button className="btn btn-rose btn-small">Bloquear</button>
            </div>
          </form>
        </section>
        <section className={styles.card}>
          <h2 className={styles.cardTitle}>Próximos bloqueios</h2>
          {blocks.length === 0 ? (
            <p className={styles.muted}>Nenhum bloqueio ativo.</p>
          ) : (
            <ul className={styles.timeline}>
              {blocks.map((b) => (
                <li key={b.id} style={{ gridTemplateColumns: '1fr auto' }}>
                  <span>
                    <span className={styles.num}>
                      {capitalize(fmtDateShort(b.starts_at))} {fmtTime(b.starts_at)} → {capitalize(fmtDateShort(b.ends_at))} {fmtTime(b.ends_at)}
                    </span>
                    <br />
                    <span className={styles.muted}>
                      {b.professional_name ?? 'Todas'}
                      {b.reason && ` · ${b.reason}`}
                    </span>
                  </span>
                  <form action={deleteBlockAction}>
                    <input type="hidden" name="id" value={b.id} />
                    <button className={styles.linkBtn}>Remover</button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
