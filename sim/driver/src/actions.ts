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
  const listed = await store.list({ prefix: `sim/mail/${email.toLowerCase()}/` })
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

export const HANDLERS: Record<string, Handler> = {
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
