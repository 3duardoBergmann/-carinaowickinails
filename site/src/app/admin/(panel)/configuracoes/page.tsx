import type { Metadata } from 'next';
import Link from 'next/link';
import { getDb } from '@/lib/db';
import { getSettings } from '@/lib/booking/engine';
import { saveSettingsAction } from '../../actions';
import { Flash, type SP } from '../Flash';
import styles from '../../admin.module.css';

export const metadata: Metadata = { title: 'Configurações' };

export default async function ConfiguracoesPage({ searchParams }: { searchParams: SP }) {
  const s = await getSettings(await getDb());
  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1 className={styles.pageTitle}>Configurações da agenda</h1>
          <p className={styles.sub}>Regras usadas no cálculo dos horários e nas alterações feitas pelas clientes.</p>
        </div>
      </div>
      <Flash searchParams={searchParams} />
      <form action={saveSettingsAction} className={styles.grid2}>
        <section className={styles.card}>
          <h2 className={styles.cardTitle}>Horários</h2>
          <div className="field">
            <label htmlFor="slot">Intervalo entre opções de horário (min)</label>
            <input id="slot" name="slot" type="number" min={5} max={120} step={5} className="input" defaultValue={s.slot_interval_min} />
            <span className="hint">Ex.: 30 mostra 9:00, 9:30, 10:00…</span>
          </div>
          <div className="field">
            <label htmlFor="buffer">Tempo livre entre atendimentos (min)</label>
            <input id="buffer" name="buffer" type="number" min={0} max={120} step={5} className="input" defaultValue={s.buffer_min} />
            <span className="hint">Para limpeza e preparo entre uma cliente e outra.</span>
          </div>
          <div className="field">
            <label htmlFor="notice">Antecedência mínima para agendar (min)</label>
            <input id="notice" name="notice" type="number" min={0} max={10080} step={15} className="input" defaultValue={s.min_notice_min} />
          </div>
          <div className="field">
            <label htmlFor="window">Agenda aberta para os próximos (dias)</label>
            <input id="window" name="window" type="number" min={1} max={365} className="input" defaultValue={s.booking_window_days} />
          </div>
          <p className={styles.muted}>
            Jornada, intervalos e folgas ficam em <Link href="/admin/profissionais">Profissionais</Link>.
          </p>
        </section>
        <section className={styles.card}>
          <h2 className={styles.cardTitle}>Cancelamento e reagendamento</h2>
          <label className={styles.check}>
            <input type="checkbox" name="allowCancel" defaultChecked={s.allow_client_cancel} /> Clientes podem cancelar pelo site
          </label>
          <label className={styles.check}>
            <input type="checkbox" name="allowReschedule" defaultChecked={s.allow_client_reschedule} /> Clientes podem reagendar pelo site
          </label>
          <div className="field">
            <label htmlFor="cancelHours">Até quantas horas antes</label>
            <input id="cancelHours" name="cancelHours" type="number" min={0} max={720} className="input" defaultValue={s.cancel_notice_hours} />
          </div>
          <div className="field">
            <label htmlFor="policy">Texto da política (aparece para a cliente)</label>
            <textarea id="policy" name="policy" className="input" maxLength={1000} defaultValue={s.cancellation_policy} />
          </div>

          <h2 className={styles.cardTitle}>Agenda online</h2>
          <label className={styles.check}>
            <input type="checkbox" name="enabled" defaultChecked={s.booking_enabled} /> Aceitar reservas pelo site
          </label>
          {!s.booking_enabled && (
            <>
              <p className={styles.banner}>
                Antes de abrir: cadastre ou bloqueie aqui todos os horários já marcados no sistema antigo (veja Migração) e
                desative o link de agendamento antigo, para não existirem duas agendas recebendo reservas.
              </p>
              <label className={styles.check}>
                <input type="checkbox" name="migrationConfirmed" /> Confirmo que os horários antigos já estão aqui
              </label>
            </>
          )}
          <div>
            <button className="btn btn-rose">Salvar configurações</button>
          </div>
        </section>
      </form>
    </>
  );
}
