import 'server-only';
import { headers } from 'next/headers';
import { getDb } from '@/lib/db';
import { BookingError } from '@/lib/booking/errors';

export async function clientIp(): Promise<string> {
  const h = await headers();
  return (h.get('x-forwarded-for')?.split(',')[0] || h.get('x-real-ip') || 'local').trim();
}

/** Lança RATE_LIMITED quando a chave excede `max` chamadas na janela. */
export async function rateLimit(key: string, max: number, windowSec: number) {
  const db = await getDb();
  // RATE_LIMIT_SCALE só é usado no ambiente de testes automatizados (muitas reservas do mesmo IP)
  const scaled = Math.max(1, Math.round(max * Number(process.env.RATE_LIMIT_SCALE ?? 1)));
  const [r] = await db.query<{ ok: boolean }>(`select hit_rate_limit($1, $2, $3) as ok`, [key, windowSec, scaled]);
  if (!r?.ok) throw new BookingError('RATE_LIMITED');
}
