/**
 * Model Serving Endpoint Detail API Route
 * GET: any authenticated user. DELETE: administrators only.
 */
import { NextRequest } from 'next/server';
import { requireAdmin, requireUser } from '@/lib/api/route-guard';
import { invalidEndpointId, proxyToMl } from '../../_lib/ml-proxy';

type Params = { params: Promise<{ endpointId: string }> };

export async function GET(_request: NextRequest, { params }: Params) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { endpointId } = await params;
  const invalid = invalidEndpointId(endpointId);
  if (invalid) return invalid;
  return proxyToMl(`/api/v1/serving/endpoints/${endpointId}`, {}, 'Failed to fetch endpoint');
}

export async function DELETE(_request: NextRequest, { params }: Params) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const { endpointId } = await params;
  const invalid = invalidEndpointId(endpointId);
  if (invalid) return invalid;
  return proxyToMl(`/api/v1/serving/endpoints/${endpointId}`, { method: 'DELETE' }, 'Failed to delete endpoint');
}
