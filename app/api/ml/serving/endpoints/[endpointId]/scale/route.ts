/**
 * Model Serving Scale API Route (administrators only: scaling has a direct cost).
 */
import { NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/api/route-guard';
import { invalidEndpointId, proxyToMl, readJsonBody } from '../../../_lib/ml-proxy';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ endpointId: string }> }
) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const { endpointId } = await params;
  const invalid = invalidEndpointId(endpointId);
  if (invalid) return invalid;
  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;
  return proxyToMl(
    `/api/v1/serving/endpoints/${endpointId}/scale`,
    { method: 'POST', body: parsed.body },
    'Scaling failed'
  );
}
