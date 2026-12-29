import { NextResponse } from 'next/server';
import { AppError } from '@/lib/db';

export function handleApiError(err) {
  if (err instanceof AppError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  console.error('[Homelab Map API Error]', err);
  return NextResponse.json(
    { error: err?.message || 'Erreur interne du serveur.' },
    { status: 500 }
  );
}

export async function readJsonBody(request) {
  try {
    return await request.json();
  } catch {
    throw new AppError('Corps JSON invalide.', 400);
  }
}
