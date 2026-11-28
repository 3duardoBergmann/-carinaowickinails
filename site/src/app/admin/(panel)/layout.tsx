import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { requireAdmin } from '@/lib/auth/admin';
import { getDb } from '@/lib/db';
import { getSettings } from '@/lib/booking/engine';
import { LogoLockup } from '@/components/brand/Logo';
import { logoutAction } from '../actions';
import { AdminNav } from './AdminNav';
import styles from '../admin.module.css';

export const metadata: Metadata = { title: { default: 'Painel', template: '%s · Painel' }, robots: { index: false, follow: false } };

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  await connection();
  const admin = await requireAdmin();
  const settings = await getSettings(await getDb());
  return (
    <div className={styles.shell}>
      <aside className={styles.side}>
        <Link href="/admin" className={styles.brand} aria-label="Painel">
          <LogoLockup idPrefix="admin" />
        </Link>
        <AdminNav variant="side" />
        <div className={styles.sideFoot}>
          <span>{admin.name || admin.email}</span>
          <Link href="/" target="_blank">
            Ver site
          </Link>
          <form action={logoutAction}>
            <button className={styles.linkBtn}>Sair</button>
          </form>
        </div>
      </aside>
      <div>
        <AdminNav variant="bar" />
        <main className={styles.main}>
          {(!settings.booking_enabled || !settings.hours_confirmed) && (
            <div className={styles.banner} role="status">
              <span>
                {!settings.hours_confirmed && 'A jornada cadastrada é provisória e precisa ser confirmada. '}
                {!settings.booking_enabled && 'A agenda online está fechada para clientes.'}
              </span>
              <Link href={!settings.hours_confirmed ? '/admin/profissionais' : '/admin/configuracoes'}>Resolver agora</Link>
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
