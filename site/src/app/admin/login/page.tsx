import type { Metadata } from 'next';
import { connection } from 'next/server';
import { redirect } from 'next/navigation';
import { getAdmin, supabaseAuthEnabled } from '@/lib/auth/admin';
import { LogoLockup } from '@/components/brand/Logo';
import { LoginForm } from './LoginForm';
import { DEMO, DEMO_ADMIN } from '@/lib/demo';
import styles from '../admin.module.css';

export const metadata: Metadata = { title: 'Entrar no painel', robots: { index: false, follow: false } };

export default async function LoginPage() {
  await connection();
  if (await getAdmin()) redirect('/admin');
  return (
    <main className={styles.login}>
      <div className={styles.loginCard}>
        <div className={styles.loginLogo}>
          <LogoLockup idPrefix="login" />
        </div>
        <h1 className={styles.cardTitle} style={{ textAlign: 'center' }}>
          Painel da agenda
        </h1>
        <LoginForm defaults={DEMO ? { email: DEMO_ADMIN.email, password: DEMO_ADMIN.password } : undefined} />
        <p className={styles.muted} style={{ textAlign: 'center' }}>
          {DEMO
            ? `Demonstração: e-mail ${DEMO_ADMIN.email} · senha ${DEMO_ADMIN.password} (já preenchidos)`
            : supabaseAuthEnabled()
              ? 'Acesso pelo Supabase Auth.'
              : 'Ambiente local: login com senha do painel.'}
        </p>
      </div>
    </main>
  );
}
