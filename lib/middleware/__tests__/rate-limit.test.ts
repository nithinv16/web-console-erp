/** @jest-environment node */

jest.mock('@/lib/supabase', () => ({
  createClient: () => ({
    rpc: async () => ({ data: null, error: { code: 'PGRST202', message: 'function not found' } }),
  }),
}))

import {
  RATE_LIMIT_SCOPE_PATTERN,
  __resetRateLimits,
  enforceRateLimit,
  sanitizeRateLimitScope,
  windowFor,
} from '../rate-limit'

describe('rate limiter', () => {
  let warn: jest.SpyInstance

  beforeEach(() => {
    __resetRateLimits()
    warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(() => warn.mockRestore())

  it('sanitises scope names to what erp_rate_limit_hit accepts', () => {
    for (const scope of ['aws-translate', 'whatsapp-send', 'Mobile Orders!', 'x'.repeat(100), '', '***']) {
      expect(sanitizeRateLimitScope(scope)).toMatch(RATE_LIMIT_SCOPE_PATTERN)
    }
    expect(sanitizeRateLimitScope('aws-translate')).toBe('aws-translate')
    expect(sanitizeRateLimitScope('Mobile Orders!')).toBe('mobile-orders')
  })

  it('maps bucket options onto a fixed window', () => {
    expect(windowFor({})).toEqual({ limit: 30, windowSeconds: 60 })
    expect(windowFor({ capacity: 10, refillPerMinute: 120 })).toEqual({ limit: 10, windowSeconds: 5 })
  })

  it('uses the shared counter and returns 429 with Retry-After', async () => {
    let hits = 0
    const supabase = {
      rpc: jest.fn(async (_fn: string, args: Record<string, unknown>) => {
        hits += 1
        const allowed = hits <= Number(args.p_limit)
        return { data: { allowed, remaining: allowed ? 1 : 0, retry_after: allowed ? 0 : 42 }, error: null }
      }),
    }

    expect(await enforceRateLimit('Scope X', 'u1', { capacity: 2, supabase })).toBeNull()
    expect(await enforceRateLimit('Scope X', 'u1', { capacity: 2, supabase })).toBeNull()
    const limited = await enforceRateLimit('Scope X', 'u1', { capacity: 2, supabase })
    expect(limited?.status).toBe(429)
    expect(limited?.headers.get('Retry-After')).toBe('42')
    expect(supabase.rpc).toHaveBeenCalledWith('erp_rate_limit_hit', {
      p_scope: 'scope-x',
      p_limit: 2,
      p_window_seconds: 60,
    })
  })

  it('falls back to memory when the RPC fails, logging once', async () => {
    const supabase = { rpc: jest.fn(async () => ({ data: null, error: { code: '28000', message: 'no auth' } })) }
    expect(await enforceRateLimit('ocr', 'u2', { capacity: 1, supabase })).toBeNull()
    const limited = await enforceRateLimit('ocr', 'u2', { capacity: 1, supabase })
    expect(limited?.status).toBe(429)
    expect(Number(limited?.headers.get('Retry-After'))).toBeGreaterThan(0)
    expect(warn).toHaveBeenCalledTimes(1)
  })

  it('falls back when the client throws, and with the default client', async () => {
    const supabase = { rpc: () => { throw new Error('network') } }
    expect(await enforceRateLimit('a', 'u3', { capacity: 1, supabase })).toBeNull()
    expect((await enforceRateLimit('a', 'u3', { capacity: 1, supabase }))?.status).toBe(429)

    // Default client (mocked): function missing -> memory.
    expect(await enforceRateLimit('b', 'u3', { capacity: 1 })).toBeNull()
    expect((await enforceRateLimit('b', 'u3', { capacity: 1 }))?.status).toBe(429)
  })
})
