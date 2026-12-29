import { NextResponse } from 'next/server';
import {
  buildSessionCookieOptions,
  createInitialAdmin,
  signSessionToken,
} from '@/lib/auth';
import { setStoredLanguage, SUPPORTED_LANGUAGES } from '@/lib/db';
import { handleApiError, readJsonBody } from '@/lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    const body = await readJsonBody(request);
    const user = createInitialAdmin(body?.username, body?.password);

    let language = null;
    if (typeof body?.language === 'string' && SUPPORTED_LANGUAGES.includes(body.language.toLowerCase())) {
      language = setStoredLanguage(body.language);
    }

    const token = signSessionToken(user.username);
    const response = NextResponse.json(
      { authenticated: true, username: user.username, language },
      { status: 201 }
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
