import './env.ts';
import { randomBytes, scrypt as _scrypt } from 'node:crypto';
import { promisify } from 'node:util';
import { openDb, migrate } from '../src/lib/db/driver.ts';

/**
 * Cria/atualiza uma administradora.
 *
 *  Modo local (sem Supabase): grava e-mail + hash scrypt da senha.
 *    npm run admin:create -- --email carina@exemplo.com --password "senha-forte" --name "Carina"
 *    (sem argumentos usa DEV_ADMIN_EMAIL / DEV_ADMIN_PASSWORD do .env.local)
 *
 *  Produção (Supabase Auth): crie a usuária em Authentication > Users no painel do
 *  Supabase e rode apenas com --email para liberá-la no painel:
 *    npm run admin:create -- --email carina@exemplo.com --name "Carina"
 */
const scrypt = promisify(_scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;
const arg = (k: string) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};

const email = (arg('email') ?? process.env.DEV_ADMIN_EMAIL ?? '').trim().toLowerCase();
const password = arg('password') ?? (arg('email') ? undefined : process.env.DEV_ADMIN_PASSWORD);
const name = arg('name') ?? 'Carina Owicki';
if (!email) throw new Error('Informe --email');
if (password && password.length < 10) throw new Error('A senha precisa ter pelo menos 10 caracteres.');

let hash: string | null = null;
if (password) {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, 64);
  hash = `scrypt$${salt.toString('base64')}$${key.toString('base64')}`;
}

const db = await openDb();
await migrate(db, 'supabase/migrations', () => {});
await db.query(
  `insert into admin_users (email, name, password_hash) values ($1, $2, $3)
   on conflict (email) do update set name = excluded.name, password_hash = coalesce(excluded.password_hash, admin_users.password_hash)`,
  [email, name, hash],
);
console.log(`Administradora liberada: ${email}${hash ? ' (login local com senha)' : ' (login pelo Supabase Auth)'}`);
await db.close();
