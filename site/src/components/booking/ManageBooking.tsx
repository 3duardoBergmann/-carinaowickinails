'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { api, statusLabel, type PublicBooking } from './types';
import { Calendar, monthBounds } from './Calendar';
import { addDaysISO, capitalize, duration, fmtDateLong, fmtTime, localISODate, money } from '@/lib/format';
import { business } from '@/content/business';
import styles from './Manage.module.css';

type Props = {
  initial: PublicBooking;
  actionUrl: string;
  availabilityRef: { manageToken?: string; bookingId?: string };
  icsUrl?: string;
  windowDays?: number;
};

/** Cartão de um agendamento com cancelamento e reagendamento conforme as regras da administradora. */
export function ManageBooking({ initial, actionUrl, availabilityRef, icsUrl, windowDays = 60 }: Props) {
  const [b, setB] = useState(initial);
  const [mode, setMode] = useState<'view' | 'cancel' | 'reschedule'>('view');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const totalMin = b.items.reduce((a, i) => a + i.durationMin, 0);
  const upcoming = new Date(b.startsAt).getTime() > Date.now();

  const act = async (body: unknown, okText: string) => {
    setBusy(true);
    setMsg(null);
    try {
      const updated = await api<PublicBooking>(actionUrl, body);
      setB(updated);
      setMode('view');
      setMsg({ kind: 'ok', text: okText });
    } catch (e) {
      setMsg({ kind: 'error', text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className={styles.card} data-status={b.status}>
      <header className={styles.head}>
        <div>
          <p className={styles.when}>{capitalize(fmtDateLong(b.startsAt))}</p>
          <p className={`${styles.time} tabular`}>
            {fmtTime(b.startsAt)} às {fmtTime(b.endsAt)}
          </p>
        </div>
        <span className={styles.status} data-status={b.status}>
          {statusLabel[b.status]}
        </span>
      </header>

      <ul className={styles.items}>
        {b.items.map((i) => (
          <li key={i.serviceId + i.startsAt}>
            <span className="tabular">{fmtTime(i.startsAt)}</span>
            <span>
              {i.service}
              <small>
                com {i.professional} · {duration(i.durationMin)}
              </small>
            </span>
            <span className="tabular">{money(i.priceCents)}</span>
          </li>
        ))}
      </ul>
      <p className={styles.total}>
        <span>Código {b.code}</span>
        <strong className="tabular">{money(b.totalCents)}</strong>
      </p>

      <AnimatePresence>
        {msg && (
          <motion.p
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className={msg.kind === 'ok' ? styles.ok : styles.err}
            role={msg.kind === 'ok' ? 'status' : 'alert'}
          >
            {msg.text}
          </motion.p>
        )}
      </AnimatePresence>

      {b.status === 'confirmed' && upcoming && mode === 'view' && (
        <div className={styles.actions}>
          {icsUrl && (
            <a className="btn btn-ghost btn-small" href={icsUrl}>
              Salvar no calendário
            </a>
          )}
          {b.can.reschedule && (
            <button type="button" className="btn btn-ghost btn-small" onClick={() => setMode('reschedule')}>
              Reagendar
            </button>
          )}
          {b.can.cancel && (
            <button type="button" className="btn btn-ghost btn-small" onClick={() => setMode('cancel')}>
              Cancelar
            </button>
          )}
          {!b.can.cancel && !b.can.reschedule && (
            <p className={styles.note}>
              Faltam menos de {b.noticeHours} horas. Para mudanças,{' '}
              <a className="link-draw" href={business.whatsapp.url} target="_blank" rel="noreferrer">
                fale com a Carina
              </a>
              .
            </p>
          )}
        </div>
      )}

      {mode === 'cancel' && (
        <div className={styles.panel}>
          <p>Cancelar este agendamento? O horário fica livre para outra cliente.</p>
          <div className={styles.actions}>
            <button type="button" className="btn btn-ghost btn-small" onClick={() => setMode('view')} disabled={busy}>
              Manter
            </button>
            <button
              type="button"
              className="btn btn-small"
              disabled={busy}
              onClick={() => act({ action: 'cancel' }, 'Agendamento cancelado.')}
            >
              Confirmar cancelamento
            </button>
          </div>
        </div>
      )}

      {mode === 'reschedule' && (
        <Reschedule
          booking={b}
          availabilityRef={availabilityRef}
          totalMin={totalMin}
          windowDays={windowDays}
          busy={busy}
          onCancel={() => setMode('view')}
          onConfirm={(startsAt) => act({ action: 'reschedule', startsAt }, 'Novo horário confirmado.')}
        />
      )}
      {b.policy && <p className={styles.policy}>{b.policy}</p>}
    </article>
  );
}

function Reschedule({
  booking, availabilityRef, totalMin, windowDays, busy, onCancel, onConfirm,
}: {
  booking: PublicBooking;
  availabilityRef: { manageToken?: string; bookingId?: string };
  totalMin: number;
  windowDays: number;
  busy: boolean;
  onCancel: () => void;
  onConfirm: (startsAt: string) => void;
}) {
  const today = localISODate();
  const lastDay = addDaysISO(today, windowDays);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [days, setDays] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [date, setDate] = useState<string | null>(null);
  const [slots, setSlots] = useState<string[] | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const items = booking.items.map((i) => ({ serviceId: i.serviceId, professionalId: i.professionalId }));

  useEffect(() => {
    const { first, last } = monthBounds(month);
    setLoading(true);
    api<{ days: string[] }>('/api/availability', {
      items,
      from: first < today ? today : first,
      to: last > lastDay ? lastDay : last,
      ...availabilityRef,
    })
      .then((r) => setDays(new Set(r.days)))
      .catch(() => setDays(new Set()))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month]);

  useEffect(() => {
    if (!date) return;
    setSlots(null);
    setSlot(null);
    api<{ slots: string[] }>('/api/availability', { items, date, ...availabilityRef })
      .then((r) => setSlots(r.slots))
      .catch(() => setSlots([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);

  return (
    <div className={styles.panel}>
      <p>Escolha o novo dia e horário ({duration(totalMin)}).</p>
      <div className={styles.resGrid}>
        <Calendar month={month} today={today} lastDay={lastDay} available={days} loading={loading} selected={date} onSelect={setDate} onMonth={setMonth} />
        <div className={styles.slots}>
          {!date && <p className={styles.note}>Escolha um dia com ponto rosa.</p>}
          {slots?.length === 0 && <p className={styles.note}>Sem horários nesse dia.</p>}
          {slots?.map((s) => (
            <button key={s} type="button" className={styles.slot} aria-pressed={slot === s} onClick={() => setSlot(s)}>
              {fmtTime(s)}
            </button>
          ))}
        </div>
      </div>
      <div className={styles.actions}>
        <button type="button" className="btn btn-ghost btn-small" onClick={onCancel} disabled={busy}>
          Voltar
        </button>
        <button type="button" className="btn btn-rose btn-small" disabled={!slot || busy} onClick={() => slot && onConfirm(slot)}>
          Confirmar novo horário
        </button>
      </div>
    </div>
  );
}
