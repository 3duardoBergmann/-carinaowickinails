import type { Metadata } from 'next';
import { ImportForm } from './ImportForm';
import styles from '../../admin.module.css';

export const metadata: Metadata = { title: 'Migração' };

export default function ImportarPage() {
  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1 className={styles.pageTitle}>Migração do sistema antigo</h1>
          <p className={styles.sub}>
            Traga os horários já marcados antes de abrir a agenda online. Os dois sistemas não são conectados.
          </p>
        </div>
      </div>
      <div className={styles.grid2}>
        <section className={styles.card}>
          <h2 className={styles.cardTitle}>Como fazer</h2>
          <ol style={{ margin: 0, paddingLeft: '1.2em', display: 'grid', gap: 8 }}>
            <li>No sistema antigo, liste as reservas futuras.</li>
            <li>
              Monte uma linha por reserva no formato abaixo (planilha salva como CSV com <strong>;</strong>) ou cadastre uma a uma em{' '}
              <a href="/admin/reservas/nova">Nova reserva</a>.
            </li>
            <li>Clique em Pré-visualizar: conflitos e erros aparecem antes de gravar.</li>
            <li>
              Escolha <strong>Importar reservas</strong> (com nome e celular, se a Carina autorizar o uso desses dados) ou{' '}
              <strong>Só bloquear horários</strong> (sem dados pessoais).
            </li>
            <li>Depois, abra a agenda online em Configurações e desative o link antigo.</li>
          </ol>
          <pre style={{ margin: 0, padding: 14, borderRadius: 12, background: 'var(--paper-2)', fontSize: '0.82rem', overflowX: 'auto' }}>
{`data;hora;servicos;nome;celular;email;observacoes
05/12/2026;14:00;Esmaltação em gel + Spa dos Pés;Nome Sobrenome;(51) 99999-9999;;
06/12/2026;09:30;Alongamento;Nome Sobrenome;(51) 98888-8888;;`}
          </pre>
          <p className={styles.muted}>Os nomes dos serviços precisam ser iguais aos do catálogo. Vários serviços: separe com +.</p>
        </section>
        <section className={styles.card}>
          <ImportForm />
        </section>
      </div>
    </>
  );
}
