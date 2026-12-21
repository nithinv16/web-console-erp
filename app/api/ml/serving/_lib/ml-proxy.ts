import { NextResponse } from 'next/server'

const ML_SERVICE_URL = process.env.ML_SERVICE_URL || 'http://localhost:8000'

/**
 * Upstream base URL and auth headers for the Python ML service. That service requires
 * `X-API-Key: <ML_SERVICE_API_KEY>` on every route (python-ml-service/app/core/security.py),
 * so with no key configured we answer 503 rather than calling it.
 */
export function mlUpstream():
  | { ok: true; baseUrl: string; headers: Record<string, string> }
  | { ok: false; response: NextResponse } {
  const apiKey = process.env.ML_SERVICE_API_KEY
  if (!apiKey) {
    console.error('[ml-proxy] ML_SERVICE_API_KEY is not configured')
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'ML service not configured', code: 'CONFIGURATION_ERROR' },
        { status: 503 }
      ),
    }
  }
  return {
    ok: true,
    baseUrl: ML_SERVICE_URL,
    headers: { 'Content-Type': 'application/json', 'X-API-Key': apiKey },
  }
}

/** Endpoint ids are interpolated into the upstream URL; reject anything path-like. */
export const ENDPOINT_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/

/** Max JSON body forwarded to the ML service. */
export const ML_MAX_BODY_BYTES = 256 * 1024

export function invalidEndpointId(endpointId: unknown): NextResponse | null {
  if (typeof endpointId === 'string' && ENDPOINT_ID_PATTERN.test(endpointId)) return null
  return NextResponse.json({ error: 'Invalid endpoint id', code: 'VALIDATION_ERROR' }, { status: 400 })
}

/** Read a size-capped JSON body; returns a 400/413 response on failure. */
export async function readJsonBody(
  request: Request
): Promise<{ ok: true; body: unknown } | { ok: false; response: NextResponse }> {
  const declared = Number(request.headers.get('content-length') || '0')
  if (Number.isFinite(declared) && declared > ML_MAX_BODY_BYTES) {
    return { ok: false, response: NextResponse.json({ error: 'Payload too large' }, { status: 413 }) }
  }
  const raw = await request.text()
  if (raw.length > ML_MAX_BODY_BYTES) {
    return { ok: false, response: NextResponse.json({ error: 'Payload too large' }, { status: 413 }) }
  }
  try {
    return { ok: true, body: JSON.parse(raw) }
  } catch {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Invalid JSON body', code: 'VALIDATION_ERROR' }, { status: 400 }),
    }
  }
}

/**
 * Forward to the ML service. Upstream error bodies are logged, not echoed: the client
 * gets the upstream status with a generic message.
 */
export async function proxyToMl(
  path: string,
  init: { method?: string; body?: unknown },
  failureMessage: string,
  successStatus = 200
): Promise<NextResponse> {
  const upstream = mlUpstream()
  if (!upstream.ok) return upstream.response
  try {
    const response = await fetch(`${upstream.baseUrl}${path}`, {
      method: init.method || 'GET',
      headers: upstream.headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    })

    if (!response.ok) {
      const detail = await response.text().catch(() => '')
      console.error(`[ml-proxy] ${init.method || 'GET'} ${path} -> ${response.status}`, detail.slice(0, 500))
      const status = response.status >= 400 && response.status < 600 ? response.status : 502
      return NextResponse.json({ error: failureMessage, code: 'UPSTREAM_ERROR' }, { status })
    }

    const data = await response.json()
    return NextResponse.json(data, { status: successStatus })
  } catch (error) {
    console.error(`[ml-proxy] ${init.method || 'GET'} ${path} failed:`, error)
    return NextResponse.json({ error: 'Failed to connect to ML service' }, { status: 503 })
  }
}
