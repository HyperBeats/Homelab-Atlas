import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { updateNodePosition } from '@/lib/db';
import { handleApiError, readJsonBody } from '@/lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(request, context) {
  try {
    requireAuth(request);
    const { id } = await context.params;
    const body = await readJsonBody(request);
    const updated = updateNodePosition(id, body?.x, body?.y);
    return NextResponse.json(updated, { status: 200 });
  } catch (err) {
    return handleApiError(err);
  }
}
