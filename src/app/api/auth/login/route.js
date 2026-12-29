import { NextResponse } from 'next/server';
import {
  authenticateCredentials,
  buildSessionCookieOptions,
  checkLoginRateLimit,
  clearFailedLogins,
  getClientIp,
  isSetupRequired,
  recordFailedLogin,
  signSessionToken,
} from '@/lib/auth';
import { AppError } from '@/lib/db';
import { handleApiError, readJsonBody } from '@/lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    if (isSetupRequired()) {
      throw new AppError("Aucun compte administrateur n'est configuré. Effectuez la configuration initiale.", 409);
    }

    const ip = getClientIp(request);
    checkLoginRateLimit(ip);

    const body = await readJsonBody(request);
    const user = authenticateCredentials(body?.username, body?.password);

    if (!user) {
      recordFailedLogin(ip);
      throw new AppError('Identifiants invalides.', 401);
    }

    clearFailedLogins(ip);
    const token = signSessionToken(user.username);

    const response = NextResponse.json(
      { authenticated: true, username: user.username },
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
