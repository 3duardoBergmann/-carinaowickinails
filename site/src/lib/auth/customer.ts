import 'server-only';
import { cookies } from 'next/headers';
import { getDb } from '@/lib/db';
import { randomDigits, sha256, signToken, verifyToken, safeEqual } from '@/lib/security/crypto';
import { rateLimit, clientIp } from '@/lib/security/rate-limit';
import { BookingError } from '@/lib/booking/errors';
import { deliverCode, smsEnabled, emailEnabled, devDelivery } from '@/lib/notify';

export const CUSTOMER_COOKIE = 'co_cliente';
const SESSION_TTL = 30 * 60;

export const lookupAvailable = () => smsEnabled() || emailEnabled() || devDelivery();

/**
 * Pede um código. A resposta é sempre a mesma, exista ou não cadastro,
 * para não revelar quem é cliente.
 */
export async function requestCode(phone: string) {
  const ip = await clientIp();
  await rateLimit(`otp-req:ip:${ip}`, 10, 60 * 60);
  await rateLimit(`otp-req:phone:${phone}`, 3, 15 * 60);
  const db = await getDb();
  const [c] = await db.query<{ email: string | null }>(`select email from customers where phone = $1`, [phone]);
  if (!c) return;
  const code = randomDigits(6);
  await db.query(
    `insert into otp_codes (phone, code_hash, expires_at) values ($1, $2, now() + interval '10 minutes')`,
    [phone, sha256(`${phone}:${code}`)],
  );
  try {
    await deliverCode(phone, c.email, code);
  } catch (e) {
    console.error('[otp] falha no envio', (e as Error).message);
  }
}

export async function verifyCode(phone: string, code: string) {
  const ip = await clientIp();
  await rateLimit(`otp-verify:ip:${ip}`, 20, 15 * 60);
  const db = await getDb();
  const [otp] = await db.query<{ id: string; code_hash: string; attempts: number }>(
    `select id, code_hash, attempts from otp_codes
      where phone = $1 and consumed_at is null and expires_at > now()
      order by created_at desc limit 1`,
    [phone],
  );
  if (!otp || otp.attempts >= 5) throw new BookingError('UNAUTHORIZED', 'Código inválido ou expirado. Peça um novo código.');
  if (!safeEqual(otp.code_hash, sha256(`${phone}:${code}`))) {
    await db.query(`update otp_codes set attempts = attempts + 1 where id = $1`, [otp.id]);
    throw new BookingError('UNAUTHORIZED', 'Código incorreto. Confira e tente de novo.');
  }
  await db.query(`update otp_codes set consumed_at = now() where id = $1`, [otp.id]);
  const [c] = await db.query<{ id: string }>(`select id from customers where phone = $1`, [phone]);
  if (!c) throw new BookingError('UNAUTHORIZED');
  const store = await cookies();
  store.set(CUSTOMER_COOKIE, signToken({ cid: c.id }, SESSION_TTL), {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_TTL,
  });
}

export async function getCustomerId(): Promise<string | null> {
  const store = await cookies();
  return verifyToken<{ cid: string }>(store.get(CUSTOMER_COOKIE)?.value)?.cid ?? null;
}

export async function logoutCustomer() {
  const store = await cookies();
  store.delete(CUSTOMER_COOKIE);
}
