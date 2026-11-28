import type { Metadata } from 'next';
import { getDb } from '@/lib/db';
import { getCatalog, type Service, type Professional } from '@/lib/booking/engine';
import { duration, money } from '@/lib/format';
import { saveServiceAction } from '../../actions';
import { Flash, type SP } from '../Flash';
import styles from '../../admin.module.css';

export const metadata: Metadata = { title: 'Serviços' };

export default async function ServicosPage({ searchParams }: { searchParams: SP }) {
  const db = await getDb();
  const { services, professionals } = await getCatalog(db, { includeInactive: true });
  const cats = [...new Set(services.map((s) => s.category))];
  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1 className={styles.pageTitle}>Serviços</h1>
          <p className={styles.sub}>Mudanças de preço valem para novas reservas. As já feitas guardam o valor original.</p>
        </div>
      </div>
      <Flash searchParams={searchParams} />
      <datalist id="cats">
        {cats.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>

      <section className={styles.card}>
        <h2 className={styles.cardTitle}>Cadastrar serviço</h2>
        <ServiceForm professionals={professionals} />
      </section>

      <section className={styles.card}>
        <h2 className={styles.cardTitle}>Catálogo</h2>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Serviço</th>
                <th>Categoria</th>
                <th>Duração</th>
                <th>Preço</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {services.map((s) => (
                <tr key={s.id}>
                  <td>
                    <strong>{s.name}</strong>
                    <details className={styles.details}>
                      <summary>Editar</summary>
                      <ServiceForm service={s} professionals={professionals} />
                    </details>
                  </td>
                  <td>{s.category}</td>
                  <td className={styles.num}>{duration(s.duration_min)}</td>
                  <td className={styles.num}>{money(s.price_cents)}</td>
                  <td>
                    <span className={styles.pill} data-s={s.active ? 'confirmed' : 'inactive'}>
                      {s.active ? 'Ativo' : 'Desativado'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

function ServiceForm({ service, professionals }: { service?: Service; professionals: Professional[] }) {
  const k = service?.id ?? 'novo';
  return (
    <form action={saveServiceAction} className={styles.form}>
      {service && <input type="hidden" name="id" value={service.id} />}
      <div className={styles.row}>
        <div className="field">
          <label htmlFor={`n-${k}`}>Nome</label>
          <input id={`n-${k}`} name="name" className="input" defaultValue={service?.name} required />
        </div>
        <div className="field">
          <label htmlFor={`c-${k}`}>Categoria</label>
          <input id={`c-${k}`} name="category" className="input" list="cats" defaultValue={service?.category} required />
        </div>
        <div className="field">
          <label htmlFor={`p-${k}`}>Preço (R$)</label>
          <input
            id={`p-${k}`}
            name="price"
            className="input"
            inputMode="decimal"
            defaultValue={service ? (service.price_cents / 100).toFixed(2).replace('.', ',') : ''}
            required
          />
        </div>
        <div className="field">
          <label htmlFor={`d-${k}`}>Duração (min)</label>
          <input id={`d-${k}`} name="duration" type="number" min={5} step={5} className="input" defaultValue={service?.duration_min ?? 60} required />
        </div>
        <div className="field" style={{ flex: '0 1 110px' }}>
          <label htmlFor={`o-${k}`}>Ordem</label>
          <input id={`o-${k}`} name="sort" type="number" className="input" defaultValue={service?.sort ?? 0} />
        </div>
      </div>
      <div className="field">
        <label htmlFor={`ds-${k}`}>Descrição (aparece no site)</label>
        <input id={`ds-${k}`} name="description" className="input" maxLength={300} defaultValue={service?.description} />
      </div>
      <fieldset style={{ border: 0, margin: 0, padding: 0 }}>
        <legend className={styles.muted}>Quem faz este serviço</legend>
        <div className={styles.actions}>
          {professionals.map((p) => (
            <label key={p.id} className={styles.check}>
              <input type="checkbox" name="professionals" value={p.id} defaultChecked={service ? service.professional_ids.includes(p.id) : true} />
              {p.name}
            </label>
          ))}
        </div>
      </fieldset>
      {service && (
        <label className={styles.check}>
          <input type="checkbox" name="active" defaultChecked={service.active} /> Disponível para agendamento
        </label>
      )}
      <div>
        <button className="btn btn-rose btn-small">{service ? 'Salvar' : 'Cadastrar serviço'}</button>
      </div>
    </form>
  );
}
