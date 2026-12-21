/**
 * Model Serving Prediction API Route (authenticated users, rate limited per user).
 */
import { NextRequest } from 'next/server';
import { requireUser } from '@/lib/api/route-guard';
import { enforceRateLimit } from '@/lib/middleware/rate-limit';
import { invalidEndpointId, proxyToMl, readJsonBody } from '../../../_lib/ml-proxy';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ endpointId: string }> }
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const limited = await enforceRateLimit('ml-predict', auth.context.userId, { capacity: 60 });
  if (limited) return limited;
  const { endpointId } = await params;
  const invalid = invalidEndpointId(endpointId);
  if (invalid) return invalid;
  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;
  return proxyToMl(
    `/api/v1/serving/endpoints/${endpointId}/predict`,
    { method: 'POST', body: parsed.body },
    'Prediction failed'
  );
}
