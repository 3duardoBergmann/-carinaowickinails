'use client';

import { useState } from 'react';
import { api, type PublicBooking } from '@/components/booking/types';
import { ManageBooking } from '@/components/booking/ManageBooking';
import { maskPhoneInput, normalizePhone } from '@/lib/phone';
import { business } from '@/content/business';
import styles from './MyBookings.module.css';

export function MyBookings({ initial, available, windowDays }: { initial: PublicBooking[] | null; available: boolean; windowDays: number }) {
  const [bookings, setBookings] = useState(initial);
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [stage, setStage] = useState<'phone' | 'code'>('phone');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  if (!available && !bookings) {
    return (
      <div className={styles.box}>
        <p>
          A consulta por código ainda não está disponível. Use o link recebido ao confirmar o agendamento ou fale com a
          Carina pelo{' '}
          <a className="link-draw" href={business.whatsapp.url} target="_blank" rel="noreferrer">
            WhatsApp
          </a>
          .
        </p>
      </div>
    );
  }

  if (bookings) {
    const now = Date.now();
    const next = bookings.filter((b) => new Date(b.startsAt).getTime() >= now && b.status === 'confirmed');
    const past = bookings.filter((b) => !next.includes(b));
    return (
      <div className={styles.list}>
        <div className={styles.row}>
          <h2 className={styles.h2}>Próximos</h2>
          <button
            type="button"
            className="btn btn-ghost btn-small"
            onClick={async () => {
              await api('/api/my/bookings', undefined, 'DELETE');
              setBookings(null);
              setStage('phone');
            }}
          >
            Sair
          </button>
        </div>
        {next.length === 0 && (
          <p className={styles.muted}>
            Nenhum horário marcado. <a className="link-draw" href="/#agendar">Agendar agora</a>
          </p>
        )}
        {next.map((b) => (
          <ManageBooking key={b.id} initial={b} actionUrl={`/api/my/bookings/${b.id}`} availabilityRef={{ bookingId: b.id }} windowDays={windowDays} />
        ))}
        {past.length > 0 && <h2 className={styles.h2}>Histórico</h2>}
        {past.map((b) => (
          <ManageBooking key={b.id} initial={b} actionUrl={`/api/my/bookings/${b.id}`} availabilityRef={{ bookingId: b.id }} windowDays={windowDays} />
        ))}
      </div>
    );
  }

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!normalizePhone(phone)) return setError('Informe um celular com DDD, como (51) 99999-9999.');
    setBusy(true);
    try {
      await api('/api/my/code', { phone });
      setStage('code');
      setInfo('Se este celular tiver agendamentos, enviamos um código. Ele vale por 10 minutos.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api('/api/my/verify', { phone, code });
      const r = await api<{ bookings: PublicBooking[] }>('/api/my/bookings');
      setBookings(r.bookings);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.box}>
      {stage === 'phone' ? (
        <form onSubmit={send} className={styles.form} noValidate>
          <div className="field">
            <label htmlFor="my-phone">Celular usado no agendamento</label>
            <input
              id="my-phone"
              className="input tabular"
              inputMode="tel"
              autoComplete="tel-national"
              placeholder="(51) 99999-9999"
              value={phone}
              onChange={(e) => setPhone(maskPhoneInput(e.target.value))}
            />
          </div>
          <button className="btn btn-rose" disabled={busy}>
            Enviar código
          </button>
        </form>
      ) : (
        <form onSubmit={verify} className={styles.form} noValidate>
          {info && <p className={styles.muted}>{info}</p>}
          <div className="field">
            <label htmlFor="my-code">Código de 6 números</label>
            <input
              id="my-code"
              className="input tabular"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            />
          </div>
          <div className={styles.row}>
            <button type="button" className="btn btn-ghost" onClick={() => setStage('phone')}>
              Trocar celular
            </button>
            <button className="btn btn-rose" disabled={busy || code.length !== 6}>
              Ver agendamentos
            </button>
          </div>
        </form>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
