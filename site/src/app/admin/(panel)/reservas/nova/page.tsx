import type { Metadata } from 'next';
import { getDb } from '@/lib/db';
import { getCatalog } from '@/lib/booking/engine';
import { duration, localISODate, money } from '@/lib/format';
import { createManualBookingAction } from '../../../actions';
import { Flash, type SP } from '../../Flash';
import styles from '../../../admin.module.css';

export const metadata: Metadata = { title: 'Nova reserva' };

export default async function NovaReserva({ searchParams }: { searchParams: SP }) {
  const db = await getDb();
  const { services, professionals } = await getCatalog(db, { includeInactive: true });
  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1 className={styles.pageTitle}>Nova reserva</h1>
          <p className={styles.sub}>Para clientes que marcaram por telefone, WhatsApp ou pelo sistema antigo.</p>
        </div>
      </div>
      <Flash searchParams={searchParams} />
      <form action={createManualBookingAction} className={styles.grid2}>
        <section className={styles.card}>
          <h2 className={styles.cardTitle}>Cliente</h2>
          <div className="field">
            <label htmlFor="name">Nome completo</label>
            <input id="name" name="name" className="input" required minLength={2} />
          </div>
          <div className="field">
            <label htmlFor="phone">Celular</label>
            <input id="phone" name="phone" className="input" inputMode="tel" placeholder="(51) 99999-9999" required />
          </div>
          <div className="field">
            <label htmlFor="email">E-mail (opcional)</label>
            <input id="email" name="email" type="email" className="input" />
          </div>
          <div className="field">
            <label htmlFor="notes">Observações</label>
            <textarea id="notes" name="notes" className="input" maxLength={1000} />
          </div>
        </section>
        <section className={styles.card}>
          <h2 className={styles.cardTitle}>Serviços, data e hora</h2>
          <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'grid', gap: 10 }}>
            <legend className={styles.muted}>Marque na ordem em que serão feitos</legend>
            {services.map((s) => {
              const eligible = professionals.filter((p) => s.professional_ids.includes(p.id));
              const list = eligible.length ? eligible : professionals;
              return (
                <div key={s.id} className={styles.row} style={{ alignItems: 'center' }}>
                  <label className={styles.check} style={{ flex: '1 1 220px' }}>
                    <input type="checkbox" name="serviceId" value={s.id} />
                    <span>
                      {s.name} <span className={styles.muted}>· {duration(s.duration_min)} · {money(s.price_cents)}{!s.active && ' · inativo'}</span>
                    </span>
                  </label>
                  <select name={`pro_${s.id}`} className={`input ${styles.select}`} style={{ flex: '0 1 200px', minHeight: 40 }} aria-label={`Profissional para ${s.name}`}>
                    {list.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              );
            })}
          </fieldset>
          <div className={styles.row}>
            <div className="field">
              <label htmlFor="date">Data</label>
              <input id="date" name="date" type="date" className="input" defaultValue={localISODate()} required />
            </div>
            <div className="field">
              <label htmlFor="time">Hora de início</label>
              <input id="time" name="time" type="time" step={300} className="input" required />
            </div>
          </div>
          <label className={styles.check}>
            <input type="checkbox" name="skipHours" /> Permitir fora da jornada (ex.: encaixe ou reserva antiga)
          </label>
          <label className={styles.check}>
            <input type="checkbox" name="imported" /> Veio do sistema antigo (marcar como importada)
          </label>
          <p className={styles.muted}>Conflitos com outras reservas e bloqueios são sempre recusados.</p>
          <button className="btn btn-rose">Criar reserva</button>
        </section>
      </form>
    </>
  );
}
