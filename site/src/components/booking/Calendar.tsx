'use client';

import { motion } from 'motion/react';
import { addDaysISO, capitalize, dateFromISO } from '@/lib/format';
import styles from './Booking.module.css';

const WEEK = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const WEEK_FULL = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const monthName = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });

type Props = {
  month: string; // YYYY-MM
  today: string; // YYYY-MM-DD
  lastDay: string;
  available: Set<string>;
  loading: boolean;
  selected: string | null;
  onSelect: (iso: string) => void;
  onMonth: (month: string) => void;
};

export function monthBounds(month: string) {
  const [y, m] = month.split('-').map(Number);
  const first = `${month}-01`;
  const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  return { first, last };
}

export function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

/** Calendário próprio: só dias com horário livre (calculados no servidor) podem ser escolhidos. */
export function Calendar({ month, today, lastDay, available, loading, selected, onSelect, onMonth }: Props) {
  const { first, last } = monthBounds(month);
  const lead = dateFromISO(first).getUTCDay();
  const days: (string | null)[] = Array.from({ length: lead }, () => null);
  for (let d = first; d <= last; d = addDaysISO(d, 1)) days.push(d);

  const canPrev = month > today.slice(0, 7);
  const canNext = shiftMonth(month, 1) <= lastDay.slice(0, 7);

  return (
    <div className={styles.calendar} aria-busy={loading}>
      <div className={styles.calHead}>
        <button type="button" className={styles.calNav} onClick={() => onMonth(shiftMonth(month, -1))} disabled={!canPrev} aria-label="Mês anterior">
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
            <path d="M10 3L5 8l5 5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <p className={styles.calMonth} aria-live="polite">
          {capitalize(monthName.format(dateFromISO(first)))}
        </p>
        <button type="button" className={styles.calNav} onClick={() => onMonth(shiftMonth(month, 1))} disabled={!canNext} aria-label="Próximo mês">
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
            <path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>
      <div className={styles.calGrid} role="grid" aria-label="Escolha o dia">
        {WEEK.map((w, i) => (
          <span key={i} className={styles.calWeek} aria-hidden title={WEEK_FULL[i]}>
            {w}
          </span>
        ))}
        {days.map((d, i) => {
          if (!d) return <span key={`x${i}`} />;
          const isOpen = available.has(d);
          const isSel = selected === d;
          const label = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(dateFromISO(d));
          return (
            <button
              key={d}
              type="button"
              role="gridcell"
              className={styles.calDay}
              data-open={isOpen || undefined}
              data-today={d === today || undefined}
              aria-selected={isSel}
              aria-label={`${label}${isOpen ? '' : ', sem horários'}`}
              disabled={!isOpen}
              onClick={() => onSelect(d)}
            >
              {isSel && <motion.span layoutId="cal-sel" className={styles.calSel} transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
              <span className={styles.calNum}>{Number(d.slice(8))}</span>
              {isOpen && !isSel && <span className={styles.calDot} aria-hidden />}
            </button>
          );
        })}
      </div>
      {loading && <div className={styles.calLoading} aria-hidden />}
    </div>
  );
}
