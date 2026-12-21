// Add custom jest matchers from jest-dom
import '@testing-library/jest-dom'
import { TextEncoder, TextDecoder } from 'util'

// This file is run before each test file

// ---------------------------------------------------------------------------
// Environment: never let tests see real credentials.
// next/jest loads .env.local (which points at the PRODUCTION Supabase project) into
// process.env. Override every secret with a dummy so no test can reach real services.
// ---------------------------------------------------------------------------
process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.supabase.co'
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-anon-key'
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key'
process.env.AUTHKEY_API_KEY = 'test-authkey-api-key'
process.env.CRON_SECRET = 'test-cron-secret'
for (const key of Object.keys(process.env)) {
  if (key.startsWith('AWS_')) process.env[key] = `test-${key.toLowerCase()}`
}
process.env.AWS_REGION = 'ap-south-1'
process.env.AWS_ACCESS_KEY_ID = 'test-aws-access-key-id'
process.env.AWS_SECRET_ACCESS_KEY = 'test-aws-secret-access-key'

// ---------------------------------------------------------------------------
// Web platform globals missing from jsdom.
// jsdom does not expose TextEncoder/TextDecoder, the Fetch API classes or
// structuredClone, even though Node 18+ has them. Copy them in when absent.
// ---------------------------------------------------------------------------
if (typeof globalThis.TextEncoder === 'undefined') globalThis.TextEncoder = TextEncoder
if (typeof globalThis.TextDecoder === 'undefined') globalThis.TextDecoder = TextDecoder

// jest-environment-jsdom gives each test file its own global object; Node's own
// fetch/Request/Response/Headers live on the outer Node realm. vm.runInThisContext
// evaluates in that outer realm, so it hands back Node's real globalThis.
const nodeGlobals = (() => {
  try {
    return require('vm').runInThisContext('globalThis')
  } catch {
    return {}
  }
})()
for (const name of ['fetch', 'Request', 'Response', 'Headers', 'FormData', 'Blob', 'ReadableStream', 'AbortController', 'AbortSignal']) {
  if (typeof globalThis[name] === 'undefined' && typeof nodeGlobals[name] !== 'undefined') {
    globalThis[name] = nodeGlobals[name]
  }
}
// No real network from unit tests: a test that forgets to mock its client must fail
// fast and deterministically instead of calling out (and possibly reaching a real
// service). Loopback is allowed for local test servers. Tests that need fetch mock it
// (jest.spyOn(global, 'fetch') / global.fetch = jest.fn()), which replaces this.
if (typeof globalThis.fetch === 'function' && process.env.ALLOW_TEST_NETWORK !== '1') {
  const realFetch = globalThis.fetch
  globalThis.fetch = function guardedFetch(input, init) {
    const raw = typeof input === 'string' ? input : input && (input.url || input.href || String(input))
    let host = ''
    try {
      host = new URL(raw, 'http://localhost').hostname
    } catch {}
    if (host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]') {
      return realFetch(input, init)
    }
    return Promise.reject(new TypeError(`fetch failed: network access is disabled in tests (${host})`))
  }
}

// Same rule for everything that opens raw sockets (AWS SDK, node-fetch, axios, pg ...):
// refuse non-loopback TCP/TLS connections before any DNS lookup happens. Core modules
// are shared by every test file in a worker, so patch once.
{
  const net = require('net')
  if (process.env.ALLOW_TEST_NETWORK !== '1' && !net.Socket.prototype.__jestNetworkGuard) {
    const LOOPBACK = new Set(['localhost', '127.0.0.1', '::1', '[::1]', '0.0.0.0'])
    const originalConnect = net.Socket.prototype.connect
    net.Socket.prototype.connect = function guardedConnect(...args) {
      let opts = args[0]
      if (Array.isArray(opts)) opts = opts[0] // internal normalized-args form
      let host
      if (opts && typeof opts === 'object') {
        host = opts.path ? null : opts.host || opts.hostname || 'localhost'
      } else if (typeof opts === 'number' || /^\d+$/.test(String(opts))) {
        host = typeof args[1] === 'string' ? args[1] : 'localhost'
      } else {
        host = null // IPC path
      }
      if (host !== null && !LOOPBACK.has(host)) {
        const err = new Error(`connect blocked: network access is disabled in tests (${host})`)
        err.code = 'ENETUNREACH'
        process.nextTick(() => this.destroy(err))
        return this
      }
      return originalConnect.apply(this, args)
    }
    net.Socket.prototype.__jestNetworkGuard = true
  }
}

// jsdom's crypto lacks randomUUID (and subtle in some versions); use Node's.
{
  const nodeCrypto = require('crypto')
  if (typeof globalThis.crypto === 'undefined') {
    globalThis.crypto = nodeCrypto.webcrypto
  } else {
    if (typeof globalThis.crypto.randomUUID !== 'function') {
      Object.defineProperty(globalThis.crypto, 'randomUUID', {
        value: () => nodeCrypto.randomUUID(),
        configurable: true,
        writable: true,
      })
    }
    if (typeof globalThis.crypto.subtle === 'undefined' && nodeCrypto.webcrypto) {
      Object.defineProperty(globalThis.crypto, 'subtle', {
        value: nodeCrypto.webcrypto.subtle,
        configurable: true,
      })
    }
  }
}

if (typeof globalThis.structuredClone === 'undefined') {
  globalThis.structuredClone =
    typeof nodeGlobals.structuredClone === 'function'
      ? nodeGlobals.structuredClone
      : (value) => JSON.parse(JSON.stringify(value))
}

// Global test timeout
jest.setTimeout(10000)

// Mock window.matchMedia for tests that use media queries. Test files that opt
// into `@jest-environment node` have no window, so only do this under jsdom.
if (typeof window !== 'undefined') {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: jest.fn().mockImplementation(query => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: jest.fn(),
      removeListener: jest.fn(),
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      dispatchEvent: jest.fn(),
    })),
  })
}

// Mock IntersectionObserver
global.IntersectionObserver = class IntersectionObserver {
  constructor() {}
  disconnect() {}
  observe() {}
  takeRecords() {
    return []
  }
  unobserve() {}
}
