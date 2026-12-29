import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { importMapData } from '@/lib/db';
import { handleApiError, readJsonBody } from '@/lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    requireAuth(request);
    const body = await readJsonBody(request);
    const data = importMapData(body);
    return NextResponse.json(data, { status: 200 });
  } catch (err) {
    return handleApiError(err);
  }
}
