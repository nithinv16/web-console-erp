/**
 * Model Serving Health API Route (authenticated users).
 */
import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/api/route-guard';
import { mlUpstream } from '../_lib/ml-proxy';

const UNHEALTHY = {
  status: 'unhealthy',
  error: 'Failed to connect to ML service',
  total_endpoints: 0,
  ready_endpoints: 0,
  background_tasks_running: false,
};

export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const upstream = mlUpstream();
  if (!upstream.ok) return upstream.response;
  try {
    const response = await fetch(`${upstream.baseUrl}/api/v1/serving/health`, {
      headers: upstream.headers,
    });
    if (!response.ok) {
      console.error('[ml-health] upstream status', response.status);
      return NextResponse.json({ ...UNHEALTHY, error: 'Health check failed' }, { status: response.status });
    }
    return NextResponse.json(await response.json());
  } catch (error) {
    console.error('Health check failed:', error);
    return NextResponse.json(UNHEALTHY, { status: 503 });
  }
}
