import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { getMapData } from '@/lib/db';
import { handleApiError } from '@/lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    requireAuth(request);
    const data = getMapData();
    return NextResponse.json(data, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
