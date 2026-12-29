import { NextResponse } from 'next/server';
import {
  buildSessionCookieOptions,
  changeUserPassword,
  requireAuth,
  signSessionToken,
} from '@/lib/auth';
import { handleApiError, readJsonBody } from '@/lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    const session = requireAuth(request);
    const body = await readJsonBody(request);
    const result = changeUserPassword(
      session.username,
      body?.currentPassword,
      body?.newPassword
    );

    const token = signSessionToken(result.username);
    const response = NextResponse.json(
      { updated: true, username: result.username },
      { status: 200 }
    );
    response.cookies.set({
      ...buildSessionCookieOptions(request),
      value: token,
    });
    return response;
  } catch (err) {
    return handleApiError(err);
  }
}
