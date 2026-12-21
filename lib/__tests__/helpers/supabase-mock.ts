/**
 * Chainable Supabase client mock for unit tests.
 *
 * Usage (inside a jest.mock factory, which cannot close over test-scope variables):
 *
 *   jest.mock('@/lib/supabase', () => {
 *     const { createSupabaseMock } = jest.requireActual('@/lib/__tests__/helpers/supabase-mock')
 *     const client = createSupabaseMock()
 *     return { createClient: () => client, supabase: client, __client: client }
 *   })
 *   const client = (jest.requireMock('@/lib/supabase') as any).__client as SupabaseMock
 *
 * or pass `createSupabaseMock()` directly to services that take a client in their constructor.
 *
 * Results are configured per table (optionally per `table:operation`, e.g. `products:insert`):
 *   - a plain object `{ data, error, count }` is returned for every query on that table
 *   - `queue(r1, r2, ...)` returns the results in order (the last one repeats once exhausted)
 *   - a function `(query) => result` decides per call (it can inspect filters/payload)
 *
 * Alternatively seed `rows` to get an in-memory table: select applies eq/neq/in/gt/gte/lt/lte/
 * like/ilike/is/order/range/limit, insert/upsert append (and return) rows, update/delete affect
 * the rows matching the filters. Canned `tables` results take precedence over `rows`.
 *
 * Every query is recorded in `client.calls.from` (table, operation, payload, filters, ...) and
 * every rpc call in `client.calls.rpc` for assertions. `client.from` / `client.rpc` are jest.fn.
 */

export interface MockResult {
  data?: any
  error?: any
  count?: number | null
  status?: number
  statusText?: string
}

export type Operation = 'select' | 'insert' | 'update' | 'upsert' | 'delete'

export interface RecordedFilter {
  method: string
  args: any[]
}

export interface RecordedQuery {
  table: string
  operation: Operation
  /** Columns passed to select() (also set when select() follows a write). */
  columns?: string
  selectOptions?: any
  /** Value passed to insert/update/upsert. */
  payload?: any
  writeOptions?: any
  /** True when select() was chained after a write (`insert(...).select()`). */
  returning: boolean
  filters: RecordedFilter[]
  modifiers: RecordedFilter[]
  terminal?: 'then' | 'single' | 'maybeSingle' | 'csv'
}

export interface RecordedRpc {
  fn: string
  args: any
  options?: any
}

type ResultLike = MockResult | Promise<MockResult>
export type TableResolver = MockResult | QueueResolver | ((query: RecordedQuery) => ResultLike)
export type RpcResolver = MockResult | QueueResolver | ((args: any, call: RecordedRpc) => ResultLike)

const QUEUE = Symbol('supabase-mock-queue')
export interface QueueResolver {
  [QUEUE]: true
  results: MockResult[]
  index: number
}

/** Results returned in order; the last one is repeated once the queue is exhausted. */
export function queue(...results: MockResult[]): QueueResolver {
  return { [QUEUE]: true, results, index: 0 }
}

function isQueue(value: any): value is QueueResolver {
  return Boolean(value && value[QUEUE])
}

function takeFromQueue(q: QueueResolver): MockResult {
  if (q.results.length === 0) return { data: null, error: null }
  const result = q.results[Math.min(q.index, q.results.length - 1)]
  q.index += 1
  return result
}

export interface MockUser {
  id: string
  email?: string
  [key: string]: any
}

export interface SupabaseMockConfig {
  tables?: Record<string, TableResolver>
  rpc?: Record<string, RpcResolver>
  rows?: Record<string, any[]>
  /** Signed-in user returned by auth.getUser()/getSession(). `null` = anonymous. */
  user?: MockUser | null
  /** Result for tables/rpcs without configuration. Defaults to `{ data: null, error: null }`. */
  defaultResult?: MockResult
}

export interface SupabaseMock {
  from: jest.Mock
  rpc: jest.Mock
  schema: jest.Mock
  channel: jest.Mock
  removeChannel: jest.Mock
  auth: {
    getUser: jest.Mock
    getSession: jest.Mock
    signInWithPassword: jest.Mock
    signInWithOtp: jest.Mock
    verifyOtp: jest.Mock
    signOut: jest.Mock
    refreshSession: jest.Mock
    onAuthStateChange: jest.Mock
    admin: { getUserById: jest.Mock; listUsers: jest.Mock }
  }
  storage: { from: jest.Mock }
  calls: { from: RecordedQuery[]; rpc: RecordedRpc[] }
  /** In-memory rows (only used for tables without a canned result). */
  rows: Record<string, any[]>
  setTable(table: string, resolver: TableResolver): SupabaseMock
  setRpc(fn: string, resolver: RpcResolver): SupabaseMock
  setRows(table: string, rows: any[]): SupabaseMock
  setUser(user: MockUser | null): SupabaseMock
  /** Recorded queries for a table, optionally filtered by operation. */
  queriesFor(table: string, operation?: Operation): RecordedQuery[]
  /** Recorded rpc calls, optionally filtered by function name. */
  rpcCalls(fn?: string): RecordedRpc[]
  /** Clear configuration, rows, recorded calls and per-test jest.fn overrides. */
  reset(config?: SupabaseMockConfig): SupabaseMock
}

const NO_ROWS_ERROR = {
  code: 'PGRST116',
  message: 'JSON object requested, multiple (or no) rows returned',
  details: 'The result contains 0 rows',
  hint: null,
}

const FILTER_METHODS = [
  'eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'like', 'ilike', 'is', 'in', 'contains', 'containedBy',
  'overlaps', 'textSearch', 'match', 'not', 'or', 'filter', 'rangeGt', 'rangeGte', 'rangeLt',
  'rangeLte', 'rangeAdjacent',
] as const

const MODIFIER_METHODS = ['order', 'range', 'limit', 'abortSignal', 'returns', 'throwOnError', 'explain'] as const

function normalise(result: MockResult | undefined | null): Required<Pick<MockResult, 'data' | 'error'>> & MockResult {
  const r = result ?? {}
  return {
    data: r.data === undefined ? null : r.data,
    error: r.error === undefined ? null : r.error,
    count: r.count === undefined ? null : r.count,
    status: r.status ?? (r.error ? 400 : 200),
    statusText: r.statusText ?? (r.error ? 'Bad Request' : 'OK'),
  }
}

function applySingle(result: MockResult, mode: 'single' | 'maybeSingle'): MockResult {
  if (result.error || !Array.isArray(result.data)) return result
  if (result.data.length === 1) return { ...result, data: result.data[0] }
  if (result.data.length === 0 && mode === 'maybeSingle') return { ...result, data: null }
  return {
    ...result,
    data: null,
    error: {
      ...NO_ROWS_ERROR,
      details: `The result contains ${result.data.length} rows`,
    },
    status: 406,
  }
}

function likeToRegExp(pattern: string, flags: string): RegExp {
  const escaped = String(pattern).replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.')
  return new RegExp(`^${escaped}$`, flags)
}

function getPath(row: any, column: string): any {
  // supports "address->>city" style json access in a simple form
  const parts = column.split(/->>?/)
  return parts.reduce((acc, key) => (acc == null ? acc : acc[key]), row)
}

function matchesFilter(row: any, f: RecordedFilter): boolean {
  const [column, value] = f.args
  const actual = typeof column === 'string' ? getPath(row, column) : undefined
  switch (f.method) {
    case 'eq': return actual === value || (actual != null && value != null && String(actual) === String(value))
    case 'neq': return !(actual === value || (actual != null && value != null && String(actual) === String(value)))
    case 'gt': return actual > value
    case 'gte': return actual >= value
    case 'lt': return actual < value
    case 'lte': return actual <= value
    case 'is': return value === null ? actual == null : actual === value
    case 'in': return Array.isArray(value) && value.some(v => v === actual || String(v) === String(actual))
    case 'like': return likeToRegExp(value, '').test(String(actual ?? ''))
    case 'ilike': return likeToRegExp(value, 'i').test(String(actual ?? ''))
    case 'match': return Object.entries(column || {}).every(([k, v]) => row[k] === v)
    case 'not': {
      // .not(column, operator, value)
      const [, operator, operand] = f.args
      return !matchesFilter(row, { method: operator, args: [column, operand] })
    }
    default: return true // or/textSearch/contains...: not evaluated in memory
  }
}

let idCounter = 0
function nextId(): string {
  idCounter += 1
  return `00000000-0000-4000-8000-${String(idCounter).padStart(12, '0')}`
}

export function createSupabaseMock(initial: SupabaseMockConfig = {}): SupabaseMock {
  let tables: Record<string, TableResolver> = {}
  let rpcs: Record<string, RpcResolver> = {}
  let defaultResult: MockResult = { data: null, error: null }
  let user: MockUser | null = null

  const calls: SupabaseMock['calls'] = { from: [], rpc: [] }

  const client = {} as SupabaseMock
  client.calls = calls
  client.rows = {}

  function configure(config: SupabaseMockConfig) {
    tables = { ...(config.tables || {}) }
    rpcs = { ...(config.rpc || {}) }
    defaultResult = config.defaultResult ?? { data: null, error: null }
    user = config.user === undefined ? { id: 'test-user-id', email: 'test@example.com' } : config.user
    client.rows = {}
    for (const [t, rows] of Object.entries(config.rows || {})) client.rows[t] = rows.map(r => ({ ...r }))
  }

  function runInMemory(q: RecordedQuery): MockResult | undefined {
    const rows = client.rows[q.table]
    if (!rows) return undefined
    const matching = rows.filter(row => q.filters.every(f => matchesFilter(row, f)))
    switch (q.operation) {
      case 'select': {
        let out = [...matching]
        for (const m of q.modifiers) {
          if (m.method === 'order') {
            const [column, opts] = m.args
            const dir = opts && opts.ascending === false ? -1 : 1
            out.sort((a, b) => (a[column] > b[column] ? dir : a[column] < b[column] ? -dir : 0))
          }
        }
        for (const m of q.modifiers) {
          if (m.method === 'range') out = out.slice(m.args[0], m.args[1] + 1)
          if (m.method === 'limit') out = out.slice(0, m.args[0])
        }
        const head = q.selectOptions && q.selectOptions.head
        return { data: head ? null : out, error: null, count: matching.length }
      }
      case 'insert':
      case 'upsert': {
        const list = (Array.isArray(q.payload) ? q.payload : [q.payload]).map(r => ({ id: nextId(), ...r }))
        rows.push(...list)
        return { data: q.returning ? list : null, error: null, count: list.length }
      }
      case 'update': {
        matching.forEach(row => Object.assign(row, q.payload))
        return { data: q.returning ? matching : null, error: null, count: matching.length }
      }
      case 'delete': {
        client.rows[q.table] = rows.filter(r => !matching.includes(r))
        return { data: q.returning ? matching : null, error: null, count: matching.length }
      }
    }
    return undefined
  }

  async function resolveQuery(q: RecordedQuery): Promise<MockResult> {
    const resolver = tables[`${q.table}:${q.operation}`] ?? tables[q.table]
    let result: MockResult | undefined
    if (resolver === undefined) {
      result = runInMemory(q) ?? defaultResult
    } else if (typeof resolver === 'function') {
      result = await resolver(q)
    } else if (isQueue(resolver)) {
      result = takeFromQueue(resolver)
    } else {
      result = resolver
    }
    let out = normalise(result)
    if (q.terminal === 'single' || q.terminal === 'maybeSingle') out = normalise(applySingle(out, q.terminal))
    return out
  }

  function createBuilder(table: string) {
    const query: RecordedQuery = {
      table,
      operation: 'select',
      returning: false,
      filters: [],
      modifiers: [],
    }
    let started = false
    const record = () => {
      if (!started) {
        started = true
        calls.from.push(query)
      }
    }

    const builder: any = {}
    builder.__query = query

    builder.select = jest.fn((columns?: string, options?: any) => {
      if (query.operation === 'select' && !started) {
        query.columns = columns ?? '*'
        query.selectOptions = options
      } else {
        query.returning = true
        query.columns = columns ?? '*'
      }
      record()
      return builder
    })
    for (const op of ['insert', 'update', 'upsert'] as const) {
      builder[op] = jest.fn((payload: any, options?: any) => {
        query.operation = op
        query.payload = payload
        query.writeOptions = options
        record()
        return builder
      })
    }
    builder.delete = jest.fn((options?: any) => {
      query.operation = 'delete'
      query.writeOptions = options
      record()
      return builder
    })
    for (const method of FILTER_METHODS) {
      builder[method] = jest.fn((...args: any[]) => {
        record()
        query.filters.push({ method, args })
        return builder
      })
    }
    for (const method of MODIFIER_METHODS) {
      builder[method] = jest.fn((...args: any[]) => {
        record()
        query.modifiers.push({ method, args })
        return builder
      })
    }
    const terminal = (mode: RecordedQuery['terminal']) => {
      record()
      query.terminal = mode
      return resolveQuery(query)
    }
    builder.single = jest.fn(() => thenable(() => terminal('single')))
    builder.maybeSingle = jest.fn(() => thenable(() => terminal('maybeSingle')))
    builder.csv = jest.fn(() => thenable(() => terminal('csv')))
    builder.then = (onFulfilled?: any, onRejected?: any) => {
      if (!query.terminal) query.terminal = 'then'
      record()
      return resolveQuery(query).then(onFulfilled, onRejected)
    }
    builder.catch = (onRejected?: any) => builder.then(undefined, onRejected)
    builder.finally = (onFinally?: any) => builder.then(
      (v: any) => { onFinally?.(); return v },
      (e: any) => { onFinally?.(); throw e },
    )
    return builder
  }

  /** A lazily-evaluated promise that still supports the builder's filter/modifier chain afterwards. */
  function thenable(run: () => Promise<MockResult>) {
    let promise: Promise<MockResult> | null = null
    const get = () => (promise ??= run())
    return {
      then: (a?: any, b?: any) => get().then(a, b),
      catch: (b?: any) => get().catch(b),
      finally: (f?: any) => get().finally(f),
    }
  }

  client.from = jest.fn((table: string) => createBuilder(table))
  client.schema = jest.fn(() => client)

  client.rpc = jest.fn((fn: string, args?: any, options?: any) => {
    const call: RecordedRpc = { fn, args: args ?? {}, options }
    calls.rpc.push(call)
    const resolve = async (): Promise<MockResult> => {
      const resolver = rpcs[fn]
      if (resolver === undefined) {
        return normalise(defaultResult)
      }
      if (typeof resolver === 'function') return normalise(await resolver(call.args, call))
      if (isQueue(resolver)) return normalise(takeFromQueue(resolver))
      return normalise(resolver)
    }
    // rpc() results are also chainable (`.rpc(...).single()`, `.select()`, filters)
    const chain: any = {}
    let modeSingle: 'single' | 'maybeSingle' | null = null
    const run = () => resolve().then(r => (modeSingle ? normalise(applySingle(r, modeSingle)) : r))
    for (const m of [...FILTER_METHODS, ...MODIFIER_METHODS, 'select']) chain[m] = jest.fn(() => chain)
    chain.single = jest.fn(() => { modeSingle = 'single'; return chain })
    chain.maybeSingle = jest.fn(() => { modeSingle = 'maybeSingle'; return chain })
    chain.then = (a?: any, b?: any) => run().then(a, b)
    chain.catch = (b?: any) => run().catch(b)
    chain.finally = (f?: any) => run().finally(f)
    return chain
  })

  const session = () =>
    user
      ? { access_token: 'test-access-token', refresh_token: 'test-refresh-token', token_type: 'bearer', user }
      : null
  const unauthenticated = { name: 'AuthSessionMissingError', message: 'Auth session missing!', status: 400 }

  client.auth = {
    getUser: jest.fn(async () => (user ? { data: { user }, error: null } : { data: { user: null }, error: unauthenticated })),
    getSession: jest.fn(async () => ({ data: { session: session() }, error: null })),
    signInWithPassword: jest.fn(async () =>
      user ? { data: { user, session: session() }, error: null } : { data: { user: null, session: null }, error: { message: 'Invalid login credentials', status: 400 } }),
    signInWithOtp: jest.fn(async () => ({ data: {}, error: null })),
    verifyOtp: jest.fn(async () => ({ data: { user, session: session() }, error: null })),
    signOut: jest.fn(async () => ({ error: null })),
    refreshSession: jest.fn(async () => ({ data: { user, session: session() }, error: null })),
    onAuthStateChange: jest.fn(() => ({ data: { subscription: { unsubscribe: jest.fn() } } })),
    admin: {
      getUserById: jest.fn(async (id: string) => ({ data: { user: user && user.id === id ? user : null }, error: null })),
      listUsers: jest.fn(async () => ({ data: { users: user ? [user] : [] }, error: null })),
    },
  }

  client.storage = {
    from: jest.fn(() => ({
      upload: jest.fn(async (path: string) => ({ data: { path }, error: null })),
      download: jest.fn(async () => ({ data: null, error: null })),
      remove: jest.fn(async () => ({ data: [], error: null })),
      list: jest.fn(async () => ({ data: [], error: null })),
      getPublicUrl: jest.fn((path: string) => ({ data: { publicUrl: `https://test.supabase.co/storage/v1/object/public/${path}` } })),
      createSignedUrl: jest.fn(async (path: string) => ({ data: { signedUrl: `https://test.supabase.co/signed/${path}` }, error: null })),
    })),
  }

  client.channel = jest.fn(() => {
    const channel: any = {}
    channel.on = jest.fn(() => channel)
    channel.subscribe = jest.fn((cb?: (status: string) => void) => { cb?.('SUBSCRIBED'); return channel })
    channel.unsubscribe = jest.fn(async () => 'ok')
    channel.send = jest.fn(async () => 'ok')
    return channel
  })
  client.removeChannel = jest.fn(async () => 'ok')

  client.setTable = (table, resolver) => { tables[table] = resolver; return client }
  client.setRpc = (fn, resolver) => { rpcs[fn] = resolver; return client }
  client.setRows = (table, rows) => { client.rows[table] = rows.map(r => ({ ...r })); return client }
  client.setUser = u => { user = u; return client }
  client.queriesFor = (table, operation) =>
    calls.from.filter(q => q.table === table && (!operation || q.operation === operation))
  client.rpcCalls = fn => calls.rpc.filter(c => !fn || c.fn === fn)
  // Remember the default implementations so reset() can undo per-test overrides such as
  // `client.rpc.mockImplementation(...)` / `client.auth.getUser.mockResolvedValue(...)`.
  const resettable: Array<[jest.Mock, (...args: any[]) => any]> = []
  const remember = (fn: jest.Mock) => {
    const impl = fn.getMockImplementation()
    if (impl) resettable.push([fn, impl])
  }
  ;[client.from, client.rpc, client.schema, client.channel, client.removeChannel, client.storage.from].forEach(remember)
  Object.values(client.auth).forEach(v => (typeof v === 'function' ? remember(v as jest.Mock) : undefined))
  Object.values(client.auth.admin).forEach(v => remember(v as jest.Mock))

  client.reset = (config = {}) => {
    calls.from.length = 0
    calls.rpc.length = 0
    for (const [fn, impl] of resettable) {
      fn.mockReset()
      fn.mockImplementation(impl)
    }
    configure(config)
    return client
  }

  configure(initial)
  return client
}

/** Helper to look up a recorded filter value, e.g. `filterValue(q, 'eq', 'seller_id')`. */
export function filterValue(query: RecordedQuery, method: string, column: string): any {
  const f = query.filters.find(x => x.method === method && x.args[0] === column)
  return f ? f.args[1] : undefined
}
