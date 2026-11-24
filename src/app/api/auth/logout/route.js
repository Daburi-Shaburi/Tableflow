import { NextResponse } from 'next/server';
import { STAFF_COOKIE_NAME } from '../../../../lib/tableside';

export async function POST() {
  const response = NextResponse.json({ message: 'Logged out.' });
  response.cookies.set(STAFF_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  return response;
}
