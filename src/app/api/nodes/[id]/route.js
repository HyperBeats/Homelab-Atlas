import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { deleteNodeById } from '@/lib/db';
import { handleApiError } from '@/lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function DELETE(request, context) {
  try {
    requireAuth(request);
    const { id } = await context.params;
    const result = deleteNodeById(id);
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    return handleApiError(err);
  }
}
