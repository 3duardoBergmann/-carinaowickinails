import type { Metadata } from 'next';
import Link from 'next/link';
import { professionalsList } from '@/lib/admin/queries';
import { saveProfessionalAction } from '../../actions';
import { Flash, type SP } from '../Flash';
import styles from '../../admin.module.css';

export const metadata: Metadata = { title: 'Profissionais' };

export default async function ProfissionaisPage({ searchParams }: { searchParams: SP }) {
  const pros = await professionalsList(true);
  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1 className={styles.pageTitle}>Profissionais</h1>
          <p className={styles.sub}>Jornada, intervalos, folgas e serviços de cada profissional.</p>
        </div>
      </div>
      <Flash searchParams={searchParams} />
      <div className={styles.grid2}>
        <section className={styles.card}>
          <h2 className={styles.cardTitle}>Equipe</h2>
          <ul className={styles.timeline}>
            {pros.map((p) => (
              <li key={p.id} style={{ gridTemplateColumns: '1fr auto' }}>
                <Link href={`/admin/profissionais/${p.id}`}>{p.name}</Link>
                <span className={styles.pill} data-s={p.active ? 'confirmed' : 'inactive'}>
                  {p.active ? 'Atendendo' : 'Desativada'}
                </span>
              </li>
            ))}
          </ul>
        </section>
        <section className={styles.card}>
          <h2 className={styles.cardTitle}>Cadastrar profissional</h2>
          <form action={saveProfessionalAction} className={styles.form}>
            <div className="field">
              <label htmlFor="pname">Nome</label>
              <input id="pname" name="name" className="input" required />
            </div>
            <div className="field">
              <label htmlFor="pbio">Descrição curta</label>
              <input id="pbio" name="bio" className="input" maxLength={200} placeholder="Ex.: Nail designer" />
            </div>
            <button className="btn btn-rose btn-small">Cadastrar</button>
          </form>
        </section>
      </div>
    </>
  );
}
