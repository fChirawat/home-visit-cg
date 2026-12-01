import { NextResponse, type NextRequest } from 'next/server';
import { HOME, ROLE_COOKIE, unsign } from '@/lib/auth/sign';

// Route protection by role prefix. The role cookie is HMAC-signed at login (server action) and the
// role layouts re-check the real session/profile on every request (defense in depth).
const PREFIX: [string, string][] = [
  ['/admin', 'admin'],
  ['/hosp', 'hosp'],
  ['/cg', 'cg'],
];

export async function middleware(req: NextRequest) {
  const path = req.nextUrl.pathname;
  const hit = PREFIX.find(([p]) => path === p || path.startsWith(p + '/'));
  const role = await unsign(req.cookies.get(ROLE_COOKIE)?.value, process.env['SESSION' + '_SECRET'] || 'dev-insecure-session-secret');
  if (!hit) {
    if (path === '/login' && role && HOME[role]) return NextResponse.redirect(new URL(HOME[role], req.url));
    return NextResponse.next();
  }
  if (!role) return NextResponse.redirect(new URL('/login', req.url));
  if (role !== hit[1]) return NextResponse.redirect(new URL(HOME[role] || '/login', req.url));
  return NextResponse.next();
}

export const config = { matcher: ['/((?!_next|api|favicon.ico).*)'] };
