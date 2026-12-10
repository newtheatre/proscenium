// defineRoute: the only way to write an API route (R1, R2, R6). Before the handler runs it checks
// the module is on, the rate limit, the challenge, the permission and then the input, so a caller
// without the ability learns nothing about the input's shape; it opens the unit
// of work, commits it after the handler returns, and shapes every refusal the same way.
import { defineEventHandler, getHeader, getQuery, getRequestIP, getResponseStatus, getRouterParams, readRawBody, setResponseHeader, setResponseStatus, type H3Event } from 'h3'
import type { z } from 'zod'
import { runInContext, useContext, type Actor, type KitContext, type KitEnv } from './context'
import { Refusal, isRefusal, DeclarationError, type RefusalBody } from './refusal'
import { useAccessProvider, can, STRONGER_REFUSAL, type Decision } from './access'
import { isEnabled } from './modules-store'
import { createUnit, type UnitOfWork } from './unit'
import { countAgainstRate, RATE_CLASSES, waitRemedy, type RateClass } from './ratelimit'
import { useRegistry } from './registry'
import { verifyTurnstile } from './turnstile'
import { nowMs } from './clock'
import { requestUrl } from './origin'
import { withoutTokens } from './tokens'
import { useSetting } from './settings-store'
import { ensureMigrated } from './migrations'
import type { AbilityName } from './registry-types'
import { PRACTICE_HEADER, PRACTICE_TICKED_HEADER, usePracticeGate } from './practice/gate'
import type { PracticeAnswer } from './practice/sample'
import { log } from './log'
import { recordRefusal } from './refusals'

export interface RouteDeclaration<I extends z.ZodType | undefined = undefined> {
  /** The ability the route requires, or 'signed-in' for any signed-in person. */
  ability?: AbilityName | 'signed-in'
  /** Says in so many words that anyone may call this route. */
  public?: true
  /** The record the ability is checked on. */
  record?: (event: H3Event) => readonly [string, string | undefined] | { type: string, id: string | undefined } | undefined
  rateLimit: RateClass
  /** Require a Turnstile challenge (quietly off when the theatre has not set the secret). */
  protect?: 'turnstile'
  /** Require an Idempotency-Key header and replay the stored response for a repeated key. */
  idempotent?: boolean
  /** The request body (or, for GET, the query) schema. With `body: 'binary'`, the query's. */
  input?: I
  /**
   * 'binary': the body is bytes the handler reads itself (readRawBody(event, false)), such as an
   * upload; the kit leaves it unread and validates the query instead. Cannot be idempotent.
   */
  body?: 'json' | 'binary'
  /**
   * Path parameters that carry a link token (Foundations part 4, T4). The kit keeps their values out
   * of the log, error reports, the idempotency record, audit rows, events and job payloads.
   */
  tokens?: readonly string[]
  /** For a route outside /api/<module>/, such as /calendar: the module that serves it. */
  module?: string
  /**
   * Practice mode (part 3). 'refuse': a marked request is refused, as signing in, passkeys,
   * recovery, erasure, setup and the update card are (M4). 'outside': the route manages practice
   * itself against the real database, so a mark neither swaps its bindings nor is required.
   * 'ticks': a read that may tick a scenario's task, such as opening an emergency card, so inside a
   * store the checks run after it as they do after a change (T1).
   */
  practice?: 'refuse' | 'outside' | 'ticks'
  /**
   * A download that takes data off the site asks for a fresh sign-in although it only reads (Matt,
   * 10 December 2026); every other read asks for none. Needs an ability.
   */
  fresh?: true
}

export interface RouteContext<I> {
  input: I
  record: { type: string, id: string } | undefined
  actor: Actor
  /** The request's unit of work. The kit commits it after the handler returns. */
  unit: UnitOfWork
}

const ROUTE = Symbol.for('proscenium.route')

/** Validates a declaration. Exported so the conformance check can read the same rules. */
export function checkRouteDeclaration(decl: RouteDeclaration<any>): void {
  if (!decl || typeof decl !== 'object') throw new DeclarationError('defineRoute', 'takes a declaration first: { ability or public: true, rateLimit }')
  if (!decl.ability && decl.public !== true) throw new DeclarationError('ability', 'a route names the ability it requires, or says public: true in so many words')
  if (decl.ability && decl.public) throw new DeclarationError('public', 'a route is either public or requires an ability, not both')
  if (!RATE_CLASSES.includes(decl.rateLimit)) throw new DeclarationError('rateLimit', `is one of ${RATE_CLASSES.join(', ')}`)
  if (decl.protect !== undefined && decl.protect !== 'turnstile') throw new DeclarationError('protect', "is 'turnstile'")
  if (decl.body !== undefined && decl.body !== 'json' && decl.body !== 'binary') throw new DeclarationError('body', "is 'json' or 'binary'")
  if (decl.body === 'binary' && decl.idempotent) throw new DeclarationError('idempotent', 'a binary body is not kept, so it cannot be replayed')
  checkRouteExtras(decl)
}

function checkRouteExtras(decl: RouteDeclaration<any>): void {
  if (decl.fresh !== undefined && (decl.fresh !== true || !decl.ability || decl.ability === 'signed-in')) throw new DeclarationError('fresh', 'is true, on a route that requires an ability')
  if (decl.practice !== undefined && !['refuse', 'outside', 'ticks'].includes(decl.practice)) throw new DeclarationError('practice', "is 'refuse', 'outside' or 'ticks'")
  if (decl.tokens !== undefined && (!Array.isArray(decl.tokens) || !decl.tokens.every(t => typeof t === 'string' && /^[a-z][a-zA-Z0-9]*$/.test(t)))) throw new DeclarationError('tokens', 'names the path parameters that carry a link token')
}

function refusalResponse(event: H3Event, refusal: Refusal): RefusalBody {
  setResponseStatus(event, refusal.status)
  return refusal.toBody()
}

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('')
}

// A page's server render calls the API through Nitro's local fetch, and those calls carry the
// Cloudflare context of the request they belong to. One kind does not: when a page fails, Nitro
// renders the error page with a local fetch of its own that carries no context, and the error page
// draws the same shell (the brand, the viewer). The bindings are the same for every request in an
// isolate, so the kit plugin remembers them from a request that arrived from outside, for that case.
let remembered: KitEnv | undefined
export function rememberEnv(env: KitEnv | undefined): void {
  if (env?.DB) remembered = env
}

function envOf(event: H3Event): KitEnv {
  const env = (event.context as any).cloudflare?.env ?? remembered
  if (!env?.DB) throw new Error('No DB binding on this request. Run under wrangler, nuxt dev with the Cloudflare preset, or a test worker')
  return env
}

// A page's server render calls several routes through Nitro's local fetch (the viewer, the brand,
// the menu, the page's own data). Each is a request of its own here, but they all belong to the one
// request that arrived from outside, and Nitro hands every one of them the same platform object. So
// what a request reads once (settings, module states, the session) is kept against that object and
// read once for the whole render, not once for each call.
const renderCaches = new WeakMap<object, KitContext['cache']>()

/** The per-request cache, shared by every internal call made while serving the same outside request. */
export function requestCache(event: H3Event): KitContext['cache'] {
  const platform = (event.context as any)._platform
  if (!platform || typeof platform !== 'object') return {}
  let cache = renderCaches.get(platform)
  if (!cache) renderCaches.set(platform, cache = {})
  return cache
}

/** The route as declared (`POST /api/box-office/orders/:id/cancel`), or its path with any link token taken out. */
function routeName(event: H3Event): string {
  const matched = (event.context as { matchedRoute?: { path?: string } }).matchedRoute?.path
  return `${event.method.toUpperCase()} ${matched ?? withoutTokens(event.path.split('?')[0]!)}`
}

function moduleOfPath(path: string): string | undefined {
  return /^\/api\/([a-z][a-z0-9-]*)(\/|$|\?)/.exec(path)?.[1]
}

/**
 * Declares an API route. A route with neither `ability` nor `public: true` fails the build (F-04);
 * a refused request gets the standard body `{ code, reason, remedy?, fields? }`.
 */
/**
 * The body as text. On Cloudflare, Nitro hands h3 a body only for POST, PUT and PATCH, so for a
 * DELETE h3 would wait for one that never arrives and the Worker is cancelled as hung. The body of
 * a DELETE is read from the request the Worker was given instead.
 */
async function bodyText(event: H3Event, method: string): Promise<string> {
  const given = (event.context as { _platform?: { cloudflare?: { request?: Request } } })._platform?.cloudflare?.request
  if (method === 'DELETE' && given) return given.bodyUsed ? '' : await given.text()
  return (await readRawBody(event, 'utf8')) ?? ''
}

export function defineRoute<I extends z.ZodType | undefined = undefined, R = unknown>(
  decl: RouteDeclaration<I>,
  handler: (event: H3Event, context: RouteContext<I extends z.ZodType ? z.output<I> : undefined>) => Promise<R> | R,
) {
  checkRouteDeclaration(decl)
  const routeHandler = defineEventHandler(async (event) => {
    const env = envOf(event)
    const waitUntil = (event.context as any).cloudflare?.context?.waitUntil?.bind((event.context as any).cloudflare.context)
    return runInContext({ env, waitUntil, requestId: getHeader(event, 'cf-ray') ?? crypto.randomUUID(), cache: requestCache(event) }, async () => {
      try {
        return await handle(event)
      }
      catch (error) {
        if (isRefusal(error)) return refusalResponse(event, error)
        if (decl.tokens?.length && error instanceof Error) {
          // An error report carries the message and stack; neither may carry the token.
          error.message = withoutTokens(error.message)
          if (error.stack) error.stack = withoutTokens(error.stack)
        }
        throw error
      }
    })
  })

  async function handle(event: H3Event) {
    const context = useContext()
    if (decl.tokens?.length) {
      const params = getRouterParams(event, { decode: true })
      context.tokens = decl.tokens.map(name => params[name]).filter((v): v is string => !!v)
    }
    await ensureMigrated()
    const registry = useRegistry()
    const module = moduleOfPath(event.path) ?? decl.module
    if (!module || !registry.modules.has(module)) throw new Refusal('core.not-found', 'There is nothing here.', { status: 404 })
    context.module = module
    context.source = { kind: 'route', name: routeName(event) }
    if (!(await isEnabled(module))) throw new Refusal('core.not-found', 'There is nothing here.', { status: 404 })

    const provider = useAccessProvider()
    let actor = await provider.actor(event)
    context.actor = actor
    actor = await practiceOrReal(event, actor)

    context.requestOrigin = requestUrl(event).origin
    context.reads = ['GET', 'HEAD'].includes(event.method.toUpperCase())
    // Cloudflare sets cf-connecting-ip itself; the first X-Forwarded-For entry is whatever the caller sent.
    context.address = getHeader(event, 'cf-connecting-ip') ?? getRequestIP(event, { xForwardedFor: true }) ?? undefined
    const who = actor.accountId ?? context.address ?? 'unknown'
    // Staff (anyone signed in with a role) read under their own, larger allowance.
    const rateClass = decl.rateLimit === 'default' && actor.accountId && actor.grants?.length ? 'staff' : decl.rateLimit
    const rate = await countAgainstRate(rateClass, who)
    if (!rate.allowed) {
      setResponseHeader(event, 'Retry-After', rate.retryAfter)
      throw new Refusal('core.rate-limit.reached', 'Too many requests. Please slow down.', { status: 429, remedy: waitRemedy(rate.retryAfter) })
    }

    const method = event.method.toUpperCase()
    const reads = method === 'GET' || method === 'HEAD'
    const binary = decl.body === 'binary'
    const rawBody = reads || binary ? '' : await bodyText(event, method)

    if (decl.protect === 'turnstile') {
      const token = getHeader(event, 'cf-turnstile-response')
      if (!(await verifyTurnstile(token, who))) throw new Refusal('core.challenge.failed', 'We could not confirm you are a person.', { status: 403, remedy: 'Complete the check, then try again.' })
    }

    const declared = typeof decl.record === 'function' ? decl.record(event) : undefined
    const record = declared ? (Array.isArray(declared) ? { type: declared[0], id: declared[1] } : declared as { type: string, id: string | undefined }) : undefined
    if (record && !record.id) throw new Refusal('core.not-found', 'There is nothing here.', { status: 404 })

    if (decl.ability) {
      const decision = await can(actor, decl.ability, record as { type: string, id: string } | undefined, decl.fresh ? { fresh: true } : {})
      if (!decision.allowed) {
        await recordRefusal(context, actor, { ability: decl.ability, record: record as { type: string, id: string } | undefined, code: decision.code })
        throw new Refusal(decision.code, decision.reason, { status: decision.status, remedy: decision.remedy })
      }
      context.ability = decl.ability === 'signed-in' ? undefined : decl.ability
      context.allowedBy = decision.by
    }

    let input: unknown
    if (decl.input) {
      let raw: unknown = reads || binary ? getQuery(event) : undefined
      if (!reads && !binary) {
        try { raw = rawBody ? JSON.parse(rawBody) : {} }
        catch { throw new Refusal('core.input.invalid', 'The request could not be read.', { status: 400 }) }
      }
      const parsed = decl.input.safeParse(raw)
      if (!parsed.success) {
        const fields: Record<string, string> = {}
        for (const issue of parsed.error.issues) fields[issue.path.join('.') || '(body)'] ??= issue.message
        throw new Refusal('core.input.invalid', 'Some of what was sent is not valid.', { status: 422, fields })
      }
      input = parsed.data
    }

    let idempotency: { key: string, route: string, hash: string } | undefined
    if (decl.idempotent) {
      const key = getHeader(event, 'idempotency-key')
      if (!key || key.length > 200) throw new Refusal('core.idempotency.key-missing', 'This request needs an Idempotency-Key header.', { status: 400 }) // not-policy: a sane header length
      const route = withoutTokens(`${method} ${event.path.split('?')[0]}`)
      const hash = await sha256(rawBody)
      const stored = await context.env.DB.prepare('SELECT account_id, request_hash, status, response, created_at FROM core_idempotency_keys WHERE key = ? AND route = ?').bind(key, route).first<{ account_id: string | null, request_hash: string, status: number, response: string, created_at: number }>()
      const keepFor = await useSetting('core.idempotency.keep-for') as number
      if (stored && stored.created_at > nowMs() - keepFor * 1000) { // not-policy: seconds to milliseconds
        // Another account's key is refused rather than replayed or overwritten: the key is the row's identity.
        if (stored.request_hash !== hash || stored.account_id !== (actor.accountId ?? null)) throw new Refusal('core.idempotency.key-reused', 'This Idempotency-Key was already used for a different request.', { status: 422, remedy: 'Use a new key for a new request.' })
        setResponseStatus(event, stored.status)
        setResponseHeader(event, 'Idempotent-Replay', 'true')
        return JSON.parse(stored.response)
      }
      idempotency = { key, route, hash }
    }

    const unit = createUnit()
    const ability = decl.ability && decl.ability !== 'signed-in' ? registry.abilities.get(decl.ability)?.decl : undefined
    let result: unknown
    try {
      result = await handler(event, { input: input as any, record: record as any, actor, unit })
    }
    catch (error) {
      // A route's own check answered "no permission" after the sign-in was what stood in the way: say that instead.
      const stronger = context.cache[STRONGER_REFUSAL] as Extract<Decision, { allowed: false }> | undefined
      if (stronger && error instanceof Refusal && error.code === 'core.access.denied') throw new Refusal(stronger.code, stronger.reason, { status: stronger.status, remedy: stronger.remedy })
      throw error
    }
    const body = result === undefined ? null : result

    if (!unit.committed) {
      // Using an audited ability writes an audit entry, even when the handler forgot to (and a
      // read under audit: 'read' is audited too).
      const writes = unit.size > 0
      if (ability && ((writes && ability.audit) || (reads && ability.audit === 'read')) && !(unit as any).items.some((i: any) => i.kind === 'audit'))
        unit.audit({ action: reads ? 'read' : method === 'DELETE' ? 'delete' : method === 'POST' ? 'create' : 'update', record: record as any })
      if (idempotency) {
        unit.add({ sql: 'INSERT OR REPLACE INTO core_idempotency_keys (key, route, account_id, request_hash, status, response, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)', params: [idempotency.key, idempotency.route, actor.accountId ?? null, idempotency.hash, getResponseStatus(event), JSON.stringify(body), nowMs()] })
      }
      await unit.commit()
    }
    else if (idempotency) {
      await context.env.DB.prepare('INSERT OR REPLACE INTO core_idempotency_keys (key, route, account_id, request_hash, status, response, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(idempotency.key, idempotency.route, actor.accountId ?? null, idempotency.hash, getResponseStatus(event), JSON.stringify(body), nowMs()).run() // outside-unit: the replay record of a request whose unit has committed
    }
    if (context.practice && (!reads || decl.practice === 'ticks') && (await afterPracticeChange({ path: event.path.split('?')[0]!, body })).length)
      setResponseHeader(event, PRACTICE_TICKED_HEADER, '1')
    return body
  }

  /**
   * Swaps the request into the person's practice store when it carries the mark (M1, M3), refuses a
   * mark where practice may not go (M4), and an unmarked change from a practice page (M2).
   */
  async function practiceOrReal(event: H3Event, actor: Actor): Promise<Actor> {
    const marked = getHeader(event, PRACTICE_HEADER) === '1'
    if (decl.practice === 'outside') return actor
    if (marked && decl.practice === 'refuse') throw new Refusal('core.practice.not-in-practice', 'This cannot be done in practice.', { status: 403, remedy: 'Leave practice first.' })
    const gate = usePracticeGate()
    if (!marked) {
      await gate.unmarked(event)
      return actor
    }
    const entry = await gate.enter(event, actor)
    const context = useContext()
    context.env = entry.env
    context.practice = entry.practice
    context.actor = entry.actor
    // Settings, module states and the session were read from the real database: read them again from the store.
    context.cache = {}
    return entry.actor
  }

  ;(routeHandler as any)[ROUTE] = decl
  return routeHandler
}

/** Ticks the scenario's tasks after a practice change commits, answering those ticked now; a failure never undoes the change. */
async function afterPracticeChange(answer: PracticeAnswer): Promise<readonly string[]> {
  try {
    return await usePracticeGate().changed?.(answer) ?? []
  }
  catch (error) {
    log.error('core.practice.tasks-failed', { error: String((error as Error)?.message ?? error) })
    return []
  }
}

export function routeDeclaration(handler: unknown): RouteDeclaration<any> | undefined {
  return (handler as any)?.[ROUTE]
}
