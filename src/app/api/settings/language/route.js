import { NextResponse } from 'next/server';
import { isSetupRequired, requireAuth } from '@/lib/auth';
import { getStoredLanguage, setStoredLanguage } from '@/lib/db';
import { handleApiError, readJsonBody } from '@/lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const language = getStoredLanguage();
    return NextResponse.json(
      { language },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request) {
  try {
    const needsSetup = isSetupRequired();
    const existingLanguage = getStoredLanguage();

    // Allow selecting initial language before account creation; require auth afterwards
    if (!needsSetup && existingLanguage !== null) {
      requireAuth(request);
    }

    const body = await readJsonBody(request);
    const language = setStoredLanguage(body?.language);
    return NextResponse.json({ language }, { status: 200 });
  } catch (err) {
    return handleApiError(err);
  }
}
