import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth/provider';
import { ROLE_COOKIE } from '@/lib/auth/sign';

export async function GET(req: Request) {
  await auth().signOut();
  const res = NextResponse.redirect(new URL('/login', req.url));
  res.cookies.delete(ROLE_COOKIE);
  return res;
}
