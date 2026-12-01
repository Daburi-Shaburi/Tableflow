import { NextResponse } from 'next/server';
import { RoleGuard, STAFF_COOKIE_NAME } from '../../../../lib/tableside';

export async function POST(request) {
  const authHeader = request.headers?.get?.('authorization') || '';
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    RoleGuard.revokeToken(authHeader.slice(7).trim());
  }

  const cookieToken = request.cookies?.get?.(STAFF_COOKIE_NAME)?.value;
  if (cookieToken) {
    RoleGuard.revokeToken(cookieToken);
  }

  const response = NextResponse.json({ message: 'Logged out.' });
  response.cookies.set(STAFF_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  return response;
}
