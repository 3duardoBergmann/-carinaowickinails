'use client';

import { useActionState } from 'react';
import { loginAction } from '../actions';
import styles from '../admin.module.css';

export function LoginForm({ defaults }: { defaults?: { email: string; password: string } }) {
  const [state, action, pending] = useActionState(loginAction, null as { error?: string } | null);
  return (
    <form action={action} className={styles.form}>
      <div className="field">
        <label htmlFor="email">E-mail</label>
        <input id="email" name="email" type="email" autoComplete="username" className="input" defaultValue={defaults?.email} required />
      </div>
      <div className="field">
        <label htmlFor="password">Senha</label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          className="input"
          defaultValue={defaults?.password}
          required
        />
      </div>
      {state?.error && (
        <p className={styles.flashErr} role="alert">
          {state.error}
        </p>
      )}
      <button className="btn btn-rose btn-block" disabled={pending}>
        {pending ? 'Entrando…' : 'Entrar'}
      </button>
    </form>
  );
}
