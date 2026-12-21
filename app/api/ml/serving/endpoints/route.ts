/**
 * Model Serving Endpoints API Route
 * Proxies requests to the Python ML service for endpoint management.
 * GET: any authenticated user. POST (create): administrators only.
 */
import { NextRequest } from 'next/server';
import { requireAdmin, requireUser } from '@/lib/api/route-guard';
import { proxyToMl, readJsonBody } from '../_lib/ml-proxy';

export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  return proxyToMl('/api/v1/serving/endpoints', {}, 'Failed to fetch endpoints');
}

export async function POST(request: NextRequest) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;
  return proxyToMl('/api/v1/serving/endpoints', { method: 'POST', body: parsed.body }, 'Failed to create endpoint', 201);
}
