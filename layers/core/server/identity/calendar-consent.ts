// Calendar consent (ID-48): read access to a person's own Google or Microsoft calendar, asked through
// the client set up for sign-in. It never creates, links or changes a sign-in (0008, Availability I1).
import type { RequestEvent } from 'nuxt/server'
import { credential, isRefusal, log, nowMs, openSpecial, refuse, sealSpecial, siteUrl, usePoint, useSetting, type UnitView } from '#kit'
import type { CalendarConsent, CalendarProvider } from '../points/calendar-consent'
import { base64url, openValue, randomToken, sealValue } from './crypto'
import { CONSENT_COOKIE, clearCookie, readCookie, safeNext, setShortCookie } from './web'
import { decodeClaims } from './oidc'
import { PROVIDERS, type SignInProvider } from './providers'

const FLOW_LIFETIME = 10 * 60 // not-policy: seconds a person has to finish at the provider
const GOOGLE_REVOKE = 'https://oauth2.googleapis.com/revoke'

/** The narrowest calendar scope each provider has (Availability I2), and what else the request carries. */
const CALENDAR: Record<CalendarProvider, { scope: string, calendar: string, refresh?: string, extra: Record<string, string> }> = {
  google: {
    scope: 'openid https://www.googleapis.com/auth/calendar.freebusy',
    calendar: 'https://www.googleapis.com/auth/calendar.freebusy',
    // `consent` every time, or Google sends no refresh token to a person who has consented before.
    extra: { access_type: 'offline', prompt: 'consent select_account' },
  },
  microsoft: {
    scope: 'openid offline_access https://graph.microsoft.com/Calendars.ReadBasic',
    calendar: 'https://graph.microsoft.com/Calendars.ReadBasic',
    refresh: 'offline_access https://graph.microsoft.com/Calendars.ReadBasic',
    extra: { prompt: 'select_account' },
  },
}

interface Flow { provider: CalendarProvider, contributor: string, accountId: string, state: string, nonce: string, verifier: string, back: string }

/** The provider has stopped accepting the consent: the person withdrew it, or it lapsed. Ask again. */
export class CalendarConsentLost extends Error {
  constructor(public provider: CalendarProvider) {
    super(`${provider} no longer accepts this calendar consent`)
  }
}

export const isCalendarProvider = (id: string): id is CalendarProvider => Object.hasOwn(CALENDAR, id)

async function client(provider: SignInProvider): Promise<{ id: string, secret: string } | null> {
  const id = await useSetting(provider.settings.clientId) as string | null
  const secret = id ? await credential(provider.secret) : null
  return id && secret ? { id, secret } : null
}

/** Whether a module may offer this provider: its client id and secret are saved. Its sign-in switch does not matter. */
export async function calendarConsentReady(provider: CalendarProvider): Promise<boolean> {
  return !!(await client(PROVIDERS[provider]))
}

/** The second redirect URI to register at the provider, beside sign-in's. */
export function calendarCallbackUrl(provider: CalendarProvider): Promise<string> {
  return siteUrl(`/api/core/calendar-consent/${provider}/callback`)
}

async function contributor(id: string): Promise<CalendarConsent> {
  const found = (await usePoint<CalendarConsent>('core.calendar-consent')).find(c => c.id === id)
  if (!found) refuse('core.not-found', 'There is nothing here.', { status: 404 })
  return found.value
}

async function timedPost(url: string, body: URLSearchParams): Promise<Response> {
  const timeout = await useSetting('core.external.timeout') as number
  return fetch(url, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'accept': 'application/json' }, body, signal: AbortSignal.timeout(timeout * 1000) }) // not-policy: seconds to milliseconds
}

/** The address to send the signed-in person to at the provider, for one module's contribution. */
export async function startCalendarConsent(event: RequestEvent, providerId: string, input: { accountId: string, for: string, back: string }): Promise<string> {
  if (!isCalendarProvider(providerId)) refuse('core.not-found', 'There is nothing here.', { status: 404 })
  const module = await contributor(input.for)
  if (!(await module.offers(providerId))) refuse('core.calendar-consent.not-offered', 'This calendar cannot be connected here.', { status: 403 })
  const provider = PROVIDERS[providerId]
  const found = await client(provider)
  if (!found) refuse('core.calendar-consent.unavailable', `${provider.label} calendars are not set up here yet.`, { status: 503, remedy: 'Ask the theatre to finish setting up the provider in Admin > Sign-in.' })
  const flow: Flow = { provider: providerId, contributor: input.for, accountId: input.accountId, state: randomToken(), nonce: randomToken(), verifier: randomToken(), back: input.back }
  setShortCookie(event, CONSENT_COOKIE, await sealValue('calendar-consent', flow), FLOW_LIFETIME)
  const challenge = base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(flow.verifier))))
  const query = new URLSearchParams({
    client_id: found.id, redirect_uri: await calendarCallbackUrl(providerId), response_type: 'code', scope: CALENDAR[providerId].scope,
    state: flow.state, nonce: flow.nonce, code_challenge: challenge, code_challenge_method: 'S256', ...CALENDAR[providerId].extra,
  })
  return `${(await provider.endpoints()).authoriseUrl}?${query}`
}

/** Google lets a person untick a scope; Microsoft names a Graph scope with or without its resource. */
function granted(scope: unknown, wanted: string): boolean {
  if (typeof scope !== 'string') return false
  const want = wanted.toLowerCase()
  return scope.split(/\s+/).some(s => s.toLowerCase() === want || want.endsWith(`/${s.toLowerCase()}`))
}

class Declined extends Error {
  constructor(public code: 'failed' | 'not-granted' | 'cancelled', reason: string) {
    super(reason)
  }
}

/** Swaps the code; `grant` is the provider's refresh token, which stays sealed from here on. */
async function swap(flow: Flow, code: string): Promise<{ subject: string, grant: string }> {
  const provider = PROVIDERS[flow.provider]
  const found = await client(provider)
  if (!found) throw new Declined('failed', 'not set up')
  const response = await timedPost((await provider.endpoints()).tokenUrl, new URLSearchParams({
    code, client_id: found.id, client_secret: found.secret, redirect_uri: await calendarCallbackUrl(flow.provider), grant_type: 'authorization_code', code_verifier: flow.verifier,
  }))
  const body = await response.json().catch(() => ({})) as { id_token?: string, refresh_token?: string, scope?: string }
  if (!response.ok || !body.id_token) throw new Declined('failed', `token endpoint answered ${response.status}`)
  if (!granted(body.scope, CALENDAR[flow.provider].calendar)) throw new Declined('not-granted', 'calendar scope not granted')
  if (!body.refresh_token) throw new Declined('failed', 'no refresh token')
  const claims = decodeClaims(provider.label, body.id_token)
  const audience = Array.isArray(claims.aud) ? claims.aud.includes(found.id) : claims.aud === found.id
  const subject = provider.subjectOf(claims)
  const valid = await provider.issuerMatches(claims) && audience && claims.exp * 1000 > nowMs() && claims.nonce === flow.nonce // not-policy: seconds to milliseconds
  if (!valid || !subject) throw new Declined('failed', 'id token did not check')
  return { subject, grant: body.refresh_token }
}

/** Everything before the module is told, as a refusal code where it fails: nothing is written yet. */
async function checked(flow: Flow, answer: Answer): Promise<{ module: CalendarConsent, subject: string, grant: string }> {
  if (!answer.accountId || flow.accountId !== answer.accountId || flow.provider !== answer.provider) throw new Declined('failed', 'another account or provider')
  if (!answer.code) throw new Declined('cancelled', answer.error ?? 'no code')
  if (answer.state !== flow.state) throw new Declined('failed', 'state')
  const module = await contributor(flow.contributor)
  if (!(await module.offers(flow.provider))) throw new Declined('failed', 'no longer offered')
  return { module, ...await swap(flow, answer.code) }
}

interface Answer { provider: string, accountId: string | null, code?: string, state?: string, error?: string }

/**
 * The provider's answer, for the person who started it in this browser: the module keeps the sealed
 * token and names where to go. Every refusal goes back to the module's page with its code.
 */
export async function finishCalendarConsent(unit: UnitView, event: RequestEvent, answer: Answer): Promise<string> {
  const flow = await openValue<Flow>('calendar-consent', readCookie(event, CONSENT_COOKIE))
  clearCookie(event, CONSENT_COOKIE)
  if (!flow) return answer.accountId ? '/' : '/sign-in'
  const back = (code: string) => `${flow.back}${flow.back.includes('?') ? '&' : '?'}consent=${encodeURIComponent(code)}`
  let given: Awaited<ReturnType<typeof checked>>
  try {
    given = await checked(flow, answer)
  }
  catch (error) {
    const declined = error instanceof Declined ? error : new Declined('failed', error instanceof Error ? error.message : String(error))
    log.warn('core.calendar-consent.refused', { provider: flow.provider, for: flow.contributor, code: declined.code, failure: declined.message })
    return back(`core.calendar-consent.${declined.code}`)
  }
  const accountId = flow.accountId
  let path: string
  try {
    path = await given.module.received(unit, { accountId, provider: flow.provider, subject: given.subject, token: (await sealSpecial(given.grant))! })
  }
  catch (error) {
    if (!isRefusal(error)) throw error
    return back((error as { code: string }).code)
  }
  unit.audit({ action: 'create', record: ['core.account', accountId], subject: accountId, detail: { calendarConsent: flow.provider, for: flow.contributor } })
  return safeNext(path) ?? flow.back
}

/** An access token for one read of the calendar, and the refresh token sealed again if the provider replaced it. */
export async function calendarAccess(providerId: CalendarProvider, sealed: string): Promise<{ accessToken: string, token: string | null }> {
  const provider = PROVIDERS[providerId]
  const found = await client(provider)
  if (!found) throw new Error(`${providerId} is not set up`)
  const refreshToken = await openSpecial(sealed)
  if (!refreshToken) throw new CalendarConsentLost(providerId)
  const refresh = CALENDAR[providerId].refresh
  const response = await timedPost((await provider.endpoints()).tokenUrl, new URLSearchParams({
    grant_type: 'refresh_token', refresh_token: refreshToken, client_id: found.id, client_secret: found.secret, ...(refresh ? { scope: refresh } : {}),
  }))
  const body = await response.json().catch(() => ({})) as { access_token?: string, refresh_token?: string, error?: string }
  if (body.error === 'invalid_grant') throw new CalendarConsentLost(providerId)
  if (!response.ok || !body.access_token) throw new Error(`${providerId} answered ${response.status}`)
  const replacement = body.refresh_token
  const rotated = replacement && replacement !== refreshToken ? await sealSpecial(replacement) : null
  return { accessToken: body.access_token, token: rotated }
}

/**
 * Withdraws the consent at the provider, for disconnecting and erasure; throws when it should be
 * tried again. Microsoft has no call to revoke one app's token, so deleting it is the revoke there.
 */
export async function revokeCalendarConsent(providerId: CalendarProvider, sealed: string): Promise<'revoked' | 'forgotten'> {
  if (providerId === 'microsoft') return 'forgotten'
  const token = await openSpecial(sealed)
  if (!token) return 'revoked'
  const response = await timedPost(GOOGLE_REVOKE, new URLSearchParams({ token }))
  if (response.ok) return 'revoked'
  const body = await response.json().catch(() => ({})) as { error?: string }
  if (response.status === 400 && body.error === 'invalid_token') return 'revoked' // not-policy: HTTP Bad Request, the token already gone
  throw new Error(`google answered ${response.status} to a revoke`)
}
