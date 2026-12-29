import { NextResponse } from 'next/server';
import { getSessionFromRequest, isEnvPasswordManaged, isSetupRequired } from '@/lib/auth';
import { getStoredLanguage } from '@/lib/db';
import { handleApiError } from '@/lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const needsSetup = isSetupRequired();
    const session = needsSetup ? null : getSessionFromRequest(request);
    const language = getStoredLanguage();

    return NextResponse.json(
      {
        authenticated: !!session,
        username: session?.username || null,
        needsSetup,
        language,
        passwordManagedByEnv: isEnvPasswordManaged(),
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
