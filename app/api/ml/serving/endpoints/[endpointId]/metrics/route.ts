/**
 * Model Serving Metrics API Route (authenticated users).
 */
import { NextRequest } from 'next/server';
import { requireUser } from '@/lib/api/route-guard';
import { invalidEndpointId, proxyToMl } from '../../../_lib/ml-proxy';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ endpointId: string }> }
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { endpointId } = await params;
  const invalid = invalidEndpointId(endpointId);
  if (invalid) return invalid;
  return proxyToMl(`/api/v1/serving/endpoints/${endpointId}/metrics`, {}, 'Failed to fetch metrics');
}
