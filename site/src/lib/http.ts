import 'server-only';
import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { BookingError, fromDbError } from '@/lib/booking/errors';

const statusFor: Record<string, number> = {
  RATE_LIMITED: 429,
  UNAUTHORIZED: 401,
  NOT_FOUND: 404,
  SLOT_UNAVAILABLE: 409,
  INTERNAL: 500,
};

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json(data, { ...init, headers: { 'Cache-Control': 'no-store', ...(init?.headers ?? {}) } });
}

/** Resposta de erro padronizada, sem detalhes internos. */
export function fail(e: unknown) {
  if (e instanceof ZodError) {
    const fields: Record<string, string> = {};
    for (const issue of e.issues) fields[issue.path.join('.')] = issue.message;
    return NextResponse.json({ error: 'VALIDATION', message: 'Confira os dados informados.', fields }, { status: 422 });
  }
  const be = e instanceof BookingError ? e : fromDbError(e);
  return NextResponse.json(
    { error: be.code, message: be.message },
    { status: statusFor[be.code] ?? 400, headers: { 'Cache-Control': 'no-store' } },
  );
}

export async function handle<T>(fn: () => Promise<T>) {
  try {
    return ok(await fn());
  } catch (e) {
    return fail(e);
  }
}

/** Bloqueia POSTs vindos de outra origem (proteção CSRF básica para APIs com cookie). */
export function assertSameOrigin(req: Request) {
  const origin = req.headers.get('origin');
  if (!origin) return;
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
  if (new URL(origin).host !== host) throw new BookingError('UNAUTHORIZED');
}
