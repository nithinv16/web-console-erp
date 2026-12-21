/**
 * Browser-side caller for the app's own /api/erp/* command routes.
 *
 * Same-origin fetch with the session cookie. Commands that create a document need an
 * `Idempotency-Key`: generate it once per user intent (lib/services/erp-rpc.ts
 * newRequestId) and pass the same key when the user retries that intent, so a retry
 * whose first attempt committed returns the original result instead of a duplicate.
 */

export class ErpApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ErpApiError';
    this.status = status;
    this.code = code;
  }
}

export interface ErpApiRequest {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  idempotencyKey?: string | null;
  signal?: AbortSignal;
}

/** Idempotency keys accepted by the routes: 8-128 of [A-Za-z0-9:_-]. */
export function sanitizeIdempotencyKey(key: string): string {
  const cleaned = key.replace(/[^A-Za-z0-9:_-]/g, '-').slice(0, 128);
  if (cleaned.length < 8) throw new Error('Idempotency key must be at least 8 characters');
  return cleaned;
}

export async function callErpApi<T = any>(path: string, request: ErpApiRequest = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (request.body !== undefined) headers['Content-Type'] = 'application/json';
  if (request.idempotencyKey) headers['Idempotency-Key'] = sanitizeIdempotencyKey(request.idempotencyKey);

  let response: Response;
  try {
    response = await fetch(path, {
      method: request.method ?? 'GET',
      headers,
      body: request.body === undefined ? undefined : JSON.stringify(request.body),
      credentials: 'same-origin',
      signal: request.signal,
    });
  } catch (error) {
    throw new ErpApiError(
      error instanceof Error && error.name === 'AbortError'
        ? 'Request cancelled'
        : 'Could not reach the server. Check your connection and try again.',
      0,
      'NETWORK_ERROR'
    );
  }

  let payload: any = null;
  const text = await response.text().catch(() => '');
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const message =
      (payload && typeof payload.error === 'string' && payload.error) ||
      (payload && typeof payload.message === 'string' && payload.message) ||
      `Request failed (${response.status})`;
    throw new ErpApiError(message, response.status, payload?.code);
  }

  return payload as T;
}
