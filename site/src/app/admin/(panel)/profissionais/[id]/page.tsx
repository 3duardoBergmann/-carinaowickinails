import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDb } from '@/lib/db';
import { getSettings } from '@/lib/booking/engine';
import { fmtDate, localISODate } from '@/lib/format';
import { deleteExceptionAction, saveExceptionAction, saveProfessionalAction, saveWeeklyHoursAction } from '../../../actions';
import { Flash, type SP } from '../../Flash';
import styles from '../../../admin.module.css';

export const metadata: Metadata = { title: 'Profissional' };

const WEEK = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const hhmm = (t: string | null) => (t ? t.slice(0, 5) : '');

export default async function ProfissionalPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = await getDb();
  const [pro] = await db.query<{ id: string; name: string; bio: string; active: boolean }>(
    `select id, name, bio, active from professionals where id = $1`,
    [id],
  );
  if (!pro) notFound();
  const [hours, exceptions, services, links, settings] = await Promise.all([
    db.query<{ weekday: number; start_time: string; end_time: string; break_start: string | null; break_end: string | null }>(
      `select weekday, start_time::text, end_time::text, break_start::text, break_end::text from weekly_hours where professional_id = $1`,
      [id],
    ),
    db.query<{ id: string; date: string; closed: boolean; start_time: string | null; end_time: string | null; note: string }>(
      `select id, date::text, closed, start_time::text, end_time::text, note from schedule_exceptions
        where professional_id = $1 and date >= current_date - 1 order by date`,
      [id],
    ),
    db.query<{ id: string; name: string; active: boolean }>(`select id, name, active from services order by sort, name`),
    db.query<{ service_id: string }>(`select service_id from professional_services where professional_id = $1`, [id]),
    getSettings(db),
  ]);
  const byDay = new Map(hours.map((h) => [h.weekday, h]));
  const linked = new Set(links.map((l) => l.service_id));

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <p className={styles.sub}>
            <Link href="/admin/profissionais">Profissionais</Link> / {pro.name}
          </p>
          <h1 className={styles.pageTitle}>{pro.name}</h1>
        </div>
      </div>
      <Flash searchParams={searchParams} />

      <section className={styles.card}>
        <h2 className={styles.cardTitle}>Jornada semanal</h2>
        {!settings.hours_confirmed && (
          <p className={styles.banner}>
            A jornada abaixo foi preenchida provisoriamente (terça a sábado, 9h às 20h). Ajuste os horários reais e salve
            marcando a confirmação.
          </p>
        )}
        <form action={saveWeeklyHoursAction} className={styles.form}>
          <input type="hidden" name="id" value={pro.id} />
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Dia</th>
                  <th>Início</th>
                  <th>Fim</th>
                  <th>Intervalo (início)</th>
                  <th>Intervalo (fim)</th>
                </tr>
              </thead>
              <tbody>
                {WEEK.map((w, d) => {
                  const h = byDay.get(d);
                  return (
                    <tr key={d}>
                      <td>
                        <label className={styles.check}>
                          <input type="checkbox" name={`on_${d}`} defaultChecked={!!h} /> {w}
                        </label>
                      </td>
                      <td>
                        <input aria-label={`Início ${w}`} type="time" step={300} name={`start_${d}`} className="input" defaultValue={hhmm(h?.start_time ?? '09:00')} />
                      </td>
                      <td>
                        <input aria-label={`Fim ${w}`} type="time" step={300} name={`end_${d}`} className="input" defaultValue={hhmm(h?.end_time ?? '18:00')} />
                      </td>
                      <td>
                        <input aria-label={`Início do intervalo ${w}`} type="time" step={300} name={`bstart_${d}`} className="input" defaultValue={hhmm(h?.break_start ?? null)} />
                      </td>
                      <td>
                        <input aria-label={`Fim do intervalo ${w}`} type="time" step={300} name={`bend_${d}`} className="input" defaultValue={hhmm(h?.break_end ?? null)} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {!settings.hours_confirmed && (
            <label className={styles.check}>
              <input type="checkbox" name="confirmHours" /> Estes são os horários reais de atendimento
            </label>
          )}
          <div>
            <button className="btn btn-rose btn-small">Salvar jornada</button>
          </div>
        </form>
      </section>

      <div className={styles.grid2}>
        <section className={styles.card}>
          <h2 className={styles.cardTitle}>Folgas e horários especiais</h2>
          <form action={saveExceptionAction} className={styles.form}>
            <input type="hidden" name="id" value={pro.id} />
            <div className={styles.row}>
              <div className="field">
                <label htmlFor="exd">Data</label>
                <input id="exd" type="date" name="date" className="input" min={localISODate()} required />
              </div>
              <div className="field">
                <label htmlFor="exk">Tipo</label>
                <select id="exk" name="kind" className={`input ${styles.select}`}>
                  <option value="closed">Folga (dia fechado)</option>
                  <option value="special">Horário especial</option>
                </select>
              </div>
            </div>
            <div className={styles.row}>
              <div className="field">
                <label htmlFor="exs">Início (horário especial)</label>
                <input id="exs" type="time" step={300} name="start" className="input" defaultValue="09:00" />
              </div>
              <div className="field">
                <label htmlFor="exe">Fim (horário especial)</label>
                <input id="exe" type="time" step={300} name="end" className="input" defaultValue="18:00" />
              </div>
            </div>
            <div className="field">
              <label htmlFor="exn">Anotação</label>
              <input id="exn" name="note" className="input" maxLength={120} placeholder="Ex.: feriado" />
            </div>
            <div>
              <button className="btn btn-ghost btn-small">Registrar</button>
            </div>
          </form>
          {exceptions.length > 0 && (
            <ul className={styles.timeline}>
              {exceptions.map((e) => (
                <li key={e.id} style={{ gridTemplateColumns: '110px 1fr auto' }}>
                  <span className={styles.num}>{fmtDate(`${e.date}T12:00:00Z`)}</span>
                  <span>
                    {e.closed ? 'Folga' : `Das ${hhmm(e.start_time)} às ${hhmm(e.end_time)}`}
                    {e.note && <span className={styles.muted}> · {e.note}</span>}
                  </span>
                  <form action={deleteExceptionAction}>
                    <input type="hidden" name="id" value={pro.id} />
                    <input type="hidden" name="exceptionId" value={e.id} />
                    <button className={styles.linkBtn}>Remover</button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={styles.card}>
          <h2 className={styles.cardTitle}>Dados e serviços</h2>
          <form action={saveProfessionalAction} className={styles.form}>
            <input type="hidden" name="id" value={pro.id} />
            <input type="hidden" name="servicesForm" value="1" />
            <div className="field">
              <label htmlFor="pn">Nome</label>
              <input id="pn" name="name" className="input" defaultValue={pro.name} required />
            </div>
            <div className="field">
              <label htmlFor="pb">Descrição curta</label>
              <input id="pb" name="bio" className="input" defaultValue={pro.bio} maxLength={200} />
            </div>
            <label className={styles.check}>
              <input type="checkbox" name="active" defaultChecked={pro.active} /> Atendendo (aparece no agendamento)
            </label>
            <fieldset style={{ border: 0, margin: 0, padding: 0, display: 'grid' }}>
              <legend className={styles.muted}>Serviços que realiza</legend>
              {services.map((s) => (
                <label key={s.id} className={styles.check}>
                  <input type="checkbox" name="services" value={s.id} defaultChecked={linked.has(s.id)} />
                  {s.name}
                  {!s.active && <span className={styles.muted}> (desativado)</span>}
                </label>
              ))}
            </fieldset>
            <div>
              <button className="btn btn-rose btn-small">Salvar</button>
            </div>
          </form>
        </section>
      </div>
    </>
  );
}
