/**
 * Servidor dos testes E2E: banco PostgreSQL (PGlite) novo e isolado a cada execução,
 * catálogo real + agenda aberta + administradora de teste, e `next start` na porta 3100.
 * Nunca toca o banco de desenvolvimento nem dados reais de clientes.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { randomBytes, scrypt as _scrypt } from 'node:crypto';
import { promisify } from 'node:util';
import { openDb, migrate } from '../src/lib/db/driver.ts';

const scrypt = promisify(_scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;
const dir = path.resolve('.data', `e2e-${Date.now()}`);
const otpFile = path.join(dir, 'otp.json');
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.resolve('.data', 'e2e-current.json'), JSON.stringify({ dir, otpFile }));

const db = await openDb({ dataDir: path.join(dir, 'pg') });
await migrate(db, 'supabase/migrations', () => {});
await db.exec(fs.readFileSync('supabase/seed.sql', 'utf8'));
await db.query(`update settings set booking_enabled = true, hours_confirmed = true`);
const salt = randomBytes(16);
const key = await scrypt(process.env.E2E_ADMIN_PASSWORD ?? 'E2e-senha-de-teste-123', salt, 64);
await db.query(`insert into admin_users (email, name, password_hash) values ($1, 'Admin Teste', $2)`, [
  process.env.E2E_ADMIN_EMAIL ?? 'e2e-admin@carinaowicki.test',
  `scrypt$${salt.toString('base64')}$${key.toString('base64')}`,
]);
await db.close();

const child = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', '3100'], {
  stdio: 'inherit',
  env: {
    ...process.env,
    PGLITE_DATA_DIR: path.join(dir, 'pg'),
    DATABASE_URL: '',
    NEXT_PUBLIC_SUPABASE_URL: '',
    NEXT_PUBLIC_SUPABASE_ANON_KEY: '',
    SESSION_SECRET: randomBytes(32).toString('base64url'),
    E2E_OTP_FILE: otpFile,
    RATE_LIMIT_SCALE: '20',
  },
});
const stop = () => child.kill();
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
child.on('exit', (code) => process.exit(code ?? 0));
