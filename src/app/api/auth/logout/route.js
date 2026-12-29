import { NextResponse } from 'next/server';
import { buildSessionCookieOptions } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request) {
  const response = NextResponse.json({ authenticated: false }, { status: 200 });
  response.cookies.set({
    ...buildSessionCookieOptions(request),
    value: '',
    maxAge: 0,
  });
  return response;
}
