import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { upsertEdge } from '@/lib/db';
import { handleApiError, readJsonBody } from '@/lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    requireAuth(request);
    const body = await readJsonBody(request);
    const edge = upsertEdge(body);
    return NextResponse.json({ edge }, { status: 200 });
  } catch (err) {
    return handleApiError(err);
  }
}
