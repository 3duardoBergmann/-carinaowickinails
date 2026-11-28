'use client';

import { useActionState } from 'react';
import { importAction, type ImportState } from './actions';
import styles from '../../admin.module.css';

const statusText: Record<string, string> = {
  ok: 'Pronta',
  conflict: 'Conflito',
  error: 'Erro',
  imported: 'Importada',
  blocked: 'Bloqueada',
};

export function ImportForm() {
  const [state, action, pending] = useActionState<ImportState, FormData>(importAction, { rows: [], mode: null, summary: '' });
  return (
    <form action={action} className={styles.form}>
      <div className="field">
        <label htmlFor="csv">Cole as linhas aqui</label>
        <textarea id="csv" name="csv" className="input" rows={8} style={{ fontFamily: 'ui-monospace, monospace', fontSize: '0.85rem' }} />
      </div>
      <div className="field">
        <label htmlFor="file">ou envie um arquivo .csv</label>
        <input id="file" name="file" type="file" accept=".csv,text/csv,text/plain" className="input" />
      </div>
      <div className={styles.actions}>
        <button className="btn btn-ghost" name="mode" value="preview" disabled={pending}>
          Pré-visualizar
        </button>
        <button className="btn btn-rose" name="mode" value="import" disabled={pending}>
          Importar reservas
        </button>
        <button className="btn btn-ghost" name="mode" value="block" disabled={pending}>
          Só bloquear horários
        </button>
      </div>
      {state.summary && (
        <p className={styles.flashOk} role="status">
          {state.summary}
        </p>
      )}
      {state.rows.length > 0 && (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Linha</th>
                <th>Data</th>
                <th>Serviços</th>
                <th>Situação</th>
              </tr>
            </thead>
            <tbody>
              {state.rows.map((r) => (
                <tr key={r.line}>
                  <td className={styles.num}>{r.line}</td>
                  <td className={styles.num}>
                    {r.date} {r.time}
                  </td>
                  <td>{r.services}</td>
                  <td>
                    <span className={styles.pill} data-s={r.status === 'ok' || r.status === 'imported' || r.status === 'blocked' ? 'confirmed' : 'cancelled'}>
                      {statusText[r.status]}
                    </span>
                    <div className={styles.muted}>{r.message}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </form>
  );
}
