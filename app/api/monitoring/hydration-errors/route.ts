import { NextRequest, NextResponse } from 'next/server';

/**
 * API endpoint for logging hydration errors from the client.
 *
 * Public (no session required; see lib/middleware/path-policy.ts), so the body is
 * capped at 16 KB and only a fixed set of string fields, each truncated, reaches the log.
 */

const MAX_BODY_BYTES = 16 * 1024;

function field(value: unknown, max: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  // Strip control characters so a caller cannot forge extra log lines.
  return value.replace(/[\u0000-\u001f\u007f]+/g, ' ').slice(0, max);
}

export async function POST(request: NextRequest) {
  const declaredLength = Number(request.headers.get('content-length') || '0');
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
    return NextResponse.json({ success: false, error: 'Payload too large' }, { status: 413 });
  }

  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid body' }, { status: 400 });
  }
  // Content-Length can be absent (chunked); check the real size too.
  if (new TextEncoder().encode(raw).length > MAX_BODY_BYTES) {
    return NextResponse.json({ success: false, error: 'Payload too large' }, { status: 413 });
  }

  let error: Record<string, unknown>;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('shape');
    error = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid JSON body' }, { status: 400 });
  }

  const timestamp = typeof error.timestamp === 'number' || typeof error.timestamp === 'string'
    ? new Date(error.timestamp)
    : new Date();

  const entry = {
    message: field(error.message, 1000),
    url: field(error.url, 500),
    timestamp: Number.isNaN(timestamp.getTime()) ? undefined : timestamp.toISOString(),
    userAgent: field(error.userAgent, 300),
    componentStack: field(error.componentStack, 4000),
  };

  if (process.env.NODE_ENV === 'production') {
    // Captured by the platform log drain.
    console.error('[Hydration Error]', entry);
  } else {
    console.log('[Dev] Hydration error logged:', entry.message);
  }

  return NextResponse.json({ success: true }, { status: 200 });
}
