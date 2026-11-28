import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createServerClient } from '@supabase/ssr';
import { getDb } from '@/lib/db';
import { signToken, verifyToken, verifyPassword } from '@/lib/security/crypto';
import { rateLimit, clientIp } from '@/lib/security/rate-limit';
import { BookingError } from '@/lib/booking/errors';

export const ADMIN_COOKIE = 'co_admin';
const SESSION_TTL = 60 * 60 * 12;

export type Admin = { id: string; email: string; name: string };

/** Produção usa o Supabase Auth; sem Supabase configurado, um login local com senha (scrypt). */
export const supabaseAuthEnabled = () =>
  !!(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

async function supabase() {
  const store = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          /* chamado de um Server Component: o proxy renova a sessão */
        }
      },
    },
  });
}

export async function getAdmin(): Promise<Admin | null> {
  const db = await getDb();
  if (supabaseAuthEnabled()) {
    const sb = await supabase();
    const { data } = await sb.auth.getUser();
    const user = data.user;
    if (!user?.email) return null;
    const [row] = await db.query<Admin>(
      `update admin_users set auth_user_id = $1
        where (auth_user_id = $1) or (auth_user_id is null and lower(email) = lower($2))
        returning id, email, name`,
      [user.id, user.email],
    );
    return row ?? null;
  }
  const store = await cookies();
  const session = verifyToken<{ sub: string }>(store.get(ADMIN_COOKIE)?.value);
  if (!session) return null;
  const [row] = await db.query<Admin>(`select id, email, name from admin_users where id = $1`, [session.sub]);
  return row ?? null;
}

export async function requireAdmin(): Promise<Admin> {
  const admin = await getAdmin();
  if (!admin) redirect('/admin/login');
  return admin;
}

export async function loginAdmin(email: string, password: string): Promise<Admin> {
  const ip = await clientIp();
  await rateLimit(`admin-login:ip:${ip}`, 10, 15 * 60);
  await rateLimit(`admin-login:email:${email.toLowerCase()}`, 5, 15 * 60);
  const db = await getDb();

  if (supabaseAuthEnabled()) {
    const sb = await supabase();
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error || !data.user) throw new BookingError('UNAUTHORIZED', 'E-mail ou senha incorretos.');
    const admin = await getAdmin();
    if (!admin) {
      await sb.auth.signOut();
      throw new BookingError('UNAUTHORIZED', 'Este usuário não tem acesso ao painel.');
    }
    return admin;
  }

  const [row] = await db.query<Admin & { password_hash: string | null }>(
    `select id, email, name, password_hash from admin_users where lower(email) = lower($1)`,
    [email],
  );
  // compara mesmo sem usuário, para não revelar quais e-mails existem pelo tempo de resposta
  const valid = await verifyPassword(password, row?.password_hash ?? 'scrypt$AAAAAAAAAAAAAAAAAAAAAA==$AAAA');
  if (!row || !valid) throw new BookingError('UNAUTHORIZED', 'E-mail ou senha incorretos.');
  const store = await cookies();
  store.set(ADMIN_COOKIE, signToken({ sub: row.id }, SESSION_TTL), {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_TTL,
  });
  return { id: row.id, email: row.email, name: row.name };
}

export async function logoutAdmin() {
  if (supabaseAuthEnabled()) {
    const sb = await supabase();
    await sb.auth.signOut();
  }
  const store = await cookies();
  store.delete(ADMIN_COOKIE);
}
