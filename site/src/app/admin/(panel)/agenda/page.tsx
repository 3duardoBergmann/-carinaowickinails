import type { Metadata } from 'next';
import Link from 'next/link';
import { agendaItems, blocksBetween, professionalsList, windowsFor } from '@/lib/admin/queries';
import { addDaysISO, capitalize, dateFromISO, localISODate, fmtTime, localTime } from '@/lib/format';
import styles from '../../admin.module.css';

export const metadata: Metadata = { title: 'Agenda' };

type View = 'dia' | 'semana' | 'mes';
const START_H = 7;
const END_H = 23;
const HOUR_PX = 64;

const weekdayF = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: 'UTC' });
const monthF = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });

function minutesOfDay(d: Date) {
  const [h, m] = localTime(d).split(':').map(Number);
  return h * 60 + m;
}

export default async function AgendaPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const view: View = sp.v === 'dia' || sp.v === 'mes' ? sp.v : 'semana';
  const today = localISODate();
  const anchor = /^\d{4}-\d{2}-\d{2}$/.test(sp.d ?? '') ? sp.d! : today;
  const pros = await professionalsList(false);
  const proId = pros.some((p) => p.id === sp.p) ? sp.p : undefined;

  let days: string[];
  let prev: string;
  let next: string;
  let title: string;
  if (view === 'dia') {
    days = [anchor];
    prev = addDaysISO(anchor, -1);
    next = addDaysISO(anchor, 1);
    title = capitalize(new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(dateFromISO(anchor)));
  } else if (view === 'semana') {
    const dow = dateFromISO(anchor).getUTCDay();
    const start = addDaysISO(anchor, -dow);
    days = Array.from({ length: 7 }, (_, i) => addDaysISO(start, i));
    prev = addDaysISO(anchor, -7);
    next = addDaysISO(anchor, 7);
    title = `${weekdayF.format(dateFromISO(days[0]))} – ${weekdayF.format(dateFromISO(days[6]))}`;
  } else {
    const first = `${anchor.slice(0, 7)}-01`;
    const dow = dateFromISO(first).getUTCDay();
    const gridStart = addDaysISO(first, -dow);
    days = Array.from({ length: 42 }, (_, i) => addDaysISO(gridStart, i));
    const pm = dateFromISO(first);
    pm.setUTCMonth(pm.getUTCMonth() - 1);
    prev = pm.toISOString().slice(0, 10);
    const nm = dateFromISO(first);
    nm.setUTCMonth(nm.getUTCMonth() + 1);
    next = nm.toISOString().slice(0, 10);
    title = capitalize(monthF.format(dateFromISO(first)));
  }

  const from = days[0];
  const to = addDaysISO(days[days.length - 1], 1);
  const [items, blocks] = await Promise.all([agendaItems(from, to, proId), blocksBetween(from, to, proId)]);
  const windowsPro = proId ?? pros[0]?.id;
  const windows = view !== 'mes' && windowsPro ? await windowsFor(windowsPro, days) : {};

  const href = (o: Partial<{ v: View; d: string; p: string | undefined }>) => {
    const q = new URLSearchParams({ v: o.v ?? view, d: o.d ?? anchor });
    const p = 'p' in o ? o.p : proId;
    if (p) q.set('p', p);
    return `/admin/agenda?${q}`;
  };

  const byDay = (d: string) => items.filter((i) => localISODate(i.starts_at) === d);
  const blocksOn = (d: string) =>
    blocks.filter((b) => localISODate(b.starts_at) <= d && localISODate(new Date(b.ends_at.getTime() - 1)) >= d);

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1 className={styles.pageTitle}>Agenda</h1>
          <p className={styles.sub}>{title}</p>
        </div>
        <div className={styles.toolbar}>
          <Link className={styles.iconBtn} href={href({ d: prev })} aria-label="Anterior">
            ‹
          </Link>
          <Link className="btn btn-ghost btn-small" href={href({ d: today })}>
            Hoje
          </Link>
          <Link className={styles.iconBtn} href={href({ d: next })} aria-label="Próximo">
            ›
          </Link>
          <nav className={styles.seg} aria-label="Visualização">
            {(['dia', 'semana', 'mes'] as View[]).map((v) => (
              <Link key={v} href={href({ v })} aria-current={view === v ? 'page' : undefined}>
                {v === 'dia' ? 'Dia' : v === 'semana' ? 'Semana' : 'Mês'}
              </Link>
            ))}
          </nav>
          {pros.length > 1 && (
            <nav className={styles.seg} aria-label="Profissional">
              <Link href={href({ p: undefined })} aria-current={!proId ? 'page' : undefined}>
                Todas
              </Link>
              {pros.map((p) => (
                <Link key={p.id} href={href({ p: p.id })} aria-current={proId === p.id ? 'page' : undefined}>
                  {p.name.split(' ')[0]}
                </Link>
              ))}
            </nav>
          )}
        </div>
      </div>

      {view === 'mes' ? (
        <div className={styles.month}>
          {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((w) => (
            <div key={w} className={styles.monthHead}>
              {w}
            </div>
          ))}
          {days.map((d) => {
            const its = byDay(d);
            const bl = blocksOn(d);
            return (
              <Link
                key={d}
                href={href({ v: 'dia', d })}
                className={styles.monthCell}
                data-out={d.slice(0, 7) !== anchor.slice(0, 7) || undefined}
                data-today={d === today || undefined}
              >
                <span className={styles.monthNum}>{Number(d.slice(8))}</span>
                {its.slice(0, 3).map((i) => (
                  <span key={i.item_id} className={styles.monthItem}>
                    {fmtTime(i.starts_at)} {i.contact_name.split(' ')[0]}
                  </span>
                ))}
                {its.length > 3 && <span className={styles.muted}>+{its.length - 3}</span>}
                {bl.length > 0 && <span className={styles.monthBlock}>Bloqueio</span>}
              </Link>
            );
          })}
        </div>
      ) : (
        <div className={styles.cal} style={{ '--days': days.length, '--hour-h': `${HOUR_PX}px` } as React.CSSProperties}>
          <div className={styles.calCorner} />
          {days.map((d) => (
            <div key={d} className={styles.calHeadCell} data-today={d === today || undefined}>
              <Link href={href({ v: 'dia', d })} style={{ textDecoration: 'none', color: 'inherit' }}>
                {capitalize(weekdayF.format(dateFromISO(d)).replace('.', ''))}
              </Link>
            </div>
          ))}
          <div className={styles.hours}>
            {Array.from({ length: END_H - START_H }, (_, i) => (
              <div key={i} className={styles.hour}>
                {String(START_H + i).padStart(2, '0')}:00
              </div>
            ))}
          </div>
          {days.map((d) => {
            const top = (min: number) => ((min - START_H * 60) / 60) * HOUR_PX;
            const wins = (windows[d] ?? []).map((w) => [minutesOfDay(w.win_start), minutesOfDay(w.win_end)] as const);
            // períodos fechados = fora das janelas
            const closed: [number, number][] = [];
            let cursor = START_H * 60;
            for (const [a, b] of wins) {
              if (a > cursor) closed.push([cursor, a]);
              cursor = Math.max(cursor, b);
            }
            if (cursor < END_H * 60) closed.push([cursor, END_H * 60]);
            return (
              <div key={d} className={styles.dayCol} style={{ height: (END_H - START_H) * HOUR_PX }}>
                {closed.map(([a, b]) => (
                  <div key={a} className={styles.closed} style={{ top: top(a), height: top(b) - top(a) }} aria-hidden />
                ))}
                {blocksOn(d).map((b) => {
                  const a = localISODate(b.starts_at) < d ? START_H * 60 : minutesOfDay(b.starts_at);
                  const e = localISODate(b.ends_at) > d ? END_H * 60 : minutesOfDay(b.ends_at);
                  return (
                    <div key={b.id + d} className={styles.blockEv} style={{ top: top(Math.max(a, START_H * 60)), height: Math.max(22, top(Math.min(e, END_H * 60)) - top(Math.max(a, START_H * 60))) }}>
                      Bloqueado{b.reason ? ` · ${b.reason}` : ''}
                    </div>
                  );
                })}
                {byDay(d).map((i) => {
                  const a = minutesOfDay(i.starts_at);
                  const e = minutesOfDay(i.ends_at);
                  return (
                    <Link
                      key={i.item_id}
                      href={`/admin/reservas/${i.booking_id}`}
                      className={styles.event}
                      data-source={i.source}
                      style={{ top: top(a), height: Math.max(26, top(e) - top(a) - 2) }}
                    >
                      <strong>
                        {fmtTime(i.starts_at)} {i.contact_name}
                      </strong>
                      <span>{i.service_name}</span>
                      {!proId && pros.length > 1 && <span className={styles.muted}>{i.professional_name}</span>}
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}
      <p className={styles.muted}>Áreas listradas: fora da jornada ou bloqueadas. Clique em um atendimento para abrir.</p>
    </>
  );
}
