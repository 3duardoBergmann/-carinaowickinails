import styles from '../admin.module.css';

export type SP = Promise<Record<string, string | string[] | undefined>>;

export async function Flash({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const ok = typeof sp.ok === 'string' ? sp.ok : null;
  const erro = typeof sp.erro === 'string' ? sp.erro : null;
  if (!ok && !erro) return null;
  return (
    <p className={erro ? styles.flashErr : styles.flashOk} role={erro ? 'alert' : 'status'}>
      {erro ?? ok}
    </p>
  );
}
