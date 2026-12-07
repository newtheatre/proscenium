// What one cast member can do, as calls to the app's own routes. Each returns a result the checker
// compares with what should have happened.
export interface Action {
  at: number
  person: string
  email: string
  kind: string
  args?: Record<string, unknown>
  expect?: 'ok' | 'refused'
}

export interface Outcome {
  at: number
  late?: number
  waited?: number
  person: string
  kind: string
  ok: boolean
  status: number
  ms: number
  detail?: string
}

export interface Ctx {
  app: Fetcher
  store: R2Bucket
  ip: string
  cookie: string | null
  setCookie: (cookie: string) => void
}

const ORIGIN = 'https://wsaf-sim.matt-is.gay'

export async function call(ctx: Ctx, method: string, path: string, body?: unknown, extra: Record<string, string> = {}): Promise<{ status: number, json: any, ms: number }> {
  const started = Date.now()
  const headers: Record<string, string> = { 'cf-connecting-ip': ctx.ip, 'x-forwarded-for': ctx.ip, 'origin': ORIGIN, 'accept': 'application/json', ...extra }
  if (body !== undefined) headers['content-type'] = 'application/json'
  if (ctx.cookie) headers.cookie = ctx.cookie
  const response = await ctx.app.fetch(`${ORIGIN}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' })
  const set = response.headers.getSetCookie?.() ?? []
  if (set.length) {
    ctx.cookie = mergeCookies(ctx.cookie, set)
    ctx.setCookie(ctx.cookie)
  }
  const text = await response.text()
  let json: any = null
  try { json = text ? JSON.parse(text) : null }
  catch { json = text.slice(0, 300) }
  return { status: response.status, json, ms: Date.now() - started }
}

function mergeCookies(current: string | null, set: string[]): string {
  const jar = new Map<string, string>()
  for (const part of (current ?? '').split('; ').filter(Boolean)) {
    const i = part.indexOf('=')
    jar.set(part.slice(0, i), part.slice(i + 1))
  }
  for (const line of set) {
    const [pair] = line.split(';')
    const i = pair!.indexOf('=')
    jar.set(pair!.slice(0, i).trim(), pair!.slice(i + 1))
  }
  return [...jar].map(([k, v]) => `${k}=${v}`).join('; ')
}

// The app's simulation mailer writes each message to the shared bucket, newest key last.
async function latestCode(store: R2Bucket, email: string, since: number): Promise<string | undefined> {
  const listed = await store.list({ prefix: `sim/mail/${email.toLowerCase()}/` }).catch(() => ({ objects: [] as R2Object[] }))
  const newest = listed.objects.map(o => o.key).sort().at(-1)
  if (!newest || Number(newest.split('/').at(-1)!.slice(0, 14)) < since) return undefined
  const mail = await store.get(newest).then(o => o?.json<{ text?: string }>())
  return mail?.text?.match(/\b(\d{6})\b/)?.[1]
}

// The instance uses Turnstile's always-pass test secret, which accepts any token.
const TEST_TOKEN = 'XXXX.DUMMY.TOKEN.XXXX'

async function signIn(ctx: Ctx, email: string): Promise<{ status: number, ms: number, waited?: number, detail?: string }> {
  const since = Date.now()
  const asked = await call(ctx, 'POST', '/api/core/sign-in/email', { address: email }, { 'cf-turnstile-response': TEST_TOKEN })
  if (asked.status >= 300) return { status: asked.status, ms: asked.ms, detail: JSON.stringify(asked.json).slice(0, 300) }
  for (let i = 0; i < 40; i++) {
    const code = await latestCode(ctx.store, email, since)
    if (code) {
      const used = await call(ctx, 'POST', '/api/core/sign-in/code', { address: email, code })
      return { status: used.status, ms: asked.ms + used.ms, waited: Date.now() - since, detail: used.status >= 300 ? JSON.stringify(used.json).slice(0, 300) : undefined }
    }
    await new Promise(r => setTimeout(r, 3000))
  }
  return { status: 0, ms: asked.ms, detail: 'no sign-in email arrived' }
}

type Handler = (ctx: Ctx, action: Action) => Promise<{ status: number, ms: number, detail?: string }>

const fail = (r: { status: number, json: any }) => JSON.stringify(r.json).slice(0, 300)
const randomId = (prefix: string) => `${prefix}_${Array.from({ length: 26 }, () => 'abcdefghijklmnopqrstuvwxyz234567'[Math.floor(Math.random() * 32)]).join('')}`

// A free ticket for one performance, kept in the bucket for the person's arrival at the door.
async function book(ctx: Ctx, a: Action): Promise<{ status: number, ms: number, detail?: string }> {
  const perf = String(a.args?.performanceId)
  const quantity = Number(a.args?.quantity ?? 1)
  const page = await call(ctx, 'GET', `/api/box-office/book/performances/${perf}`)
  if (page.status >= 300) return { status: page.status, ms: page.ms, detail: `page ${fail(page)}` }
  const band = (page.json?.bands ?? []).find((b: any) => b.kind !== 'wheelchair' && b.types?.length) ?? page.json?.bands?.[0]
  const type = band?.types?.[0]
  if (!band || !type) return { status: 409, ms: page.ms, detail: `nothing to book ${JSON.stringify(page.json).slice(0, 200)}` }
  const basket = await call(ctx, 'POST', '/api/box-office/baskets', { performanceId: perf, lines: [{ bandId: band.bandId, ticketTypeId: type.ticketTypeId, quantity }] }, { 'cf-turnstile-response': TEST_TOKEN, 'idempotency-key': crypto.randomUUID() })
  if (basket.status >= 300) return { status: basket.status, ms: page.ms + basket.ms, detail: `basket ${fail(basket)}` }
  const done = await call(ctx, 'POST', `/api/box-office/baskets/${basket.json.orderId}/checkout`, { expectedTotalMinor: basket.json.totalMinor, email: a.email, name: String(a.args?.name ?? 'Guest') }, { 'x-basket-token': basket.json.token, 'idempotency-key': crypto.randomUUID() })
  const ms = page.ms + basket.ms + done.ms
  if (done.status >= 300 || done.json?.state !== 'confirmed') return { status: done.status >= 300 ? done.status : 422, ms, detail: `checkout ${fail(done)}` }
  await ctx.store.put(`sim/tickets/${perf}/${a.person}.json`, JSON.stringify({ reference: done.json.reference, codes: done.json.doorCodes, quantity }))
  return { status: done.status, ms, detail: `page ${page.ms} basket ${basket.ms} checkout ${done.ms}` }
}

// Turning up: a ticket holder joins the queue the steward scans from.
async function arrive(ctx: Ctx, a: Action): Promise<{ status: number, ms: number, detail?: string }> {
  const perf = String(a.args?.performanceId)
  const ticket = await ctx.store.get(`sim/tickets/${perf}/${a.person}.json`).then(o => o?.json<{ codes: string[] }>())
  if (!ticket) return { status: 204, ms: 0, detail: 'no ticket' }
  for (const code of ticket.codes) await ctx.store.put(`sim/arrivals/${perf}/${Date.now()}-${a.person}-${code.slice(-6)}.json`, JSON.stringify({ code, person: a.person }))
  return { status: 200, ms: 0 }
}

// A steward scans everyone queuing since the last sweep, as the door phone would.
async function doorSweep(ctx: Ctx, a: Action): Promise<{ status: number, ms: number, detail?: string }> {
  const perf = String(a.args?.performanceId)
  const listed = await ctx.store.list({ prefix: `sim/arrivals/${perf}/` })
  let ms = 0
  const results: Record<string, number> = {}
  for (const o of listed.objects) {
    const arrival = await ctx.store.get(o.key).then(x => x?.json<{ code: string }>())
    if (!arrival) continue
    const r = await call(ctx, 'POST', `/api/box-office/performances/${perf}/scan`, { code: arrival.code, deviceLabel: String(a.args?.device ?? 'Door') }, { 'idempotency-key': crypto.randomUUID() })
    ms += r.ms
    const outcome = r.status >= 300 ? `http-${r.status}` : String(r.json?.result ?? r.json?.outcome ?? 'ok')
    results[outcome] = (results[outcome] ?? 0) + 1
    if (r.status >= 300) return { status: r.status, ms, detail: `scan ${fail(r)}` }
    await ctx.store.put(`sim/scanned/${perf}/${o.key.split('/').at(-1)}`, JSON.stringify({ ...arrival, result: r.json }))
    await ctx.store.delete(o.key)
  }
  return { status: 200, ms, detail: Object.keys(results).length ? JSON.stringify(results) : undefined }
}

export const HANDLERS: Record<string, Handler> = {
  'book': book,
  'arrive': arrive,
  'door-sweep': doorSweep,
  // A tally counter at a walk-up venue, sent as the door app sends its taps.
  'headcount': async (ctx, a) => {
    const r = await call(ctx, 'POST', `/api/box-office/performances/${a.args?.performanceId}/headcount/taps`, { deviceLabel: String(a.args?.device ?? 'Tally'), items: [{ kind: String(a.args?.direction ?? 'in'), id: randomId('hct'), quantity: Number(a.args?.quantity ?? 1), at: Date.now() }] }, { 'idempotency-key': crypto.randomUUID() })
    return { status: r.status, ms: r.ms, detail: r.status >= 300 ? fail(r) : undefined }
  },
  'plan-add': async (ctx, a) => {
    const r = await call(ctx, 'PUT', `/api/festival/plan/${a.args?.performanceId}`, {}, { 'idempotency-key': crypto.randomUUID() })
    return { status: r.status, ms: r.ms, detail: r.status >= 300 ? fail(r) : undefined }
  },
  // Takes up to `count` open shifts, preferring the person's own venue and duty.
  'crew-sign-up': async (ctx, a) => {
    const open = await call(ctx, 'GET', `/api/front-of-house/open-shifts${a.args?.productionId ? `?productionId=${a.args.productionId}` : ''}`)
    if (open.status >= 300) return { status: open.status, ms: open.ms, detail: `open ${fail(open)}` }
    const want = String(a.args?.duty ?? '')
    const venue = String(a.args?.venue ?? '')
    const shifts = (open.json?.shifts ?? []) as any[]
    const free = shifts.filter(s => s.eligible && !s.overlaps && s.placesFree > 0 && (!a.args?.performanceId || s.performanceId === a.args.performanceId))
    const score = (s: any) => (s.dutyName === want ? 2 : 0) + (venue && String(s.title).startsWith(venue) ? 1 : 0) + Math.random()
    let ms = open.ms
    let taken = 0
    for (const s of free.sort((x, y) => score(y) - score(x)).slice(0, Number(a.args?.count ?? 2) * 2)) {
      if (taken >= Number(a.args?.count ?? 2)) break
      const r = await call(ctx, 'POST', `/api/front-of-house/shifts/${s.id}/sign-up`, {}, { 'idempotency-key': crypto.randomUUID() })
      ms += r.ms
      if (r.status < 300) taken++
    }
    return { status: taken ? 200 : 409, ms, detail: `took ${taken} of ${free.length} open` }
  },
  'sign-in': (ctx, a) => signIn(ctx, a.email),
  'browse': async (ctx, a) => {
    const r = await call(ctx, 'GET', String(a.args?.path ?? '/'))
    return { status: r.status, ms: r.ms, detail: r.status >= 300 ? String(a.args?.path) : undefined }
  },
  'api': async (ctx, a) => {
    const r = await call(ctx, String(a.args?.method ?? 'GET'), String(a.args?.path), a.args?.body)
    return { status: r.status, ms: r.ms, detail: r.status >= 300 ? JSON.stringify(r.json).slice(0, 300) : undefined }
  },
}
