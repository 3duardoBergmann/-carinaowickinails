import { NextResponse, type NextRequest } from 'next/server';

/**
 * Checagem otimista: sem cookie de sessão, /admin vai direto para o login.
 * A autorização real acontece no servidor (requireAdmin) em cada página e ação.
 */
export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname.startsWith('/admin') && !pathname.startsWith('/admin/login')) {
    const hasLocal = req.cookies.has('co_admin');
    const hasSupabase = req.cookies.getAll().some((c) => c.name.startsWith('sb-') && c.name.includes('auth-token'));
    if (!hasLocal && !hasSupabase) {
      return NextResponse.redirect(new URL('/admin/login', req.url));
    }
  }
  return NextResponse.next();
}

export const config = { matcher: ['/admin/:path*'] };
