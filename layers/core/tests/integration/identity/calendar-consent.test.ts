// Calendar consent (ID-48): a module asks for a person's Google or Microsoft calendar through the
// provider set up for sign-in, gets a sealed refresh token back, and nobody is ever signed in by it.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { openSpecial, sealSpecial } from '#kit'
import { Browser, clearSetting, grantDirectly, leaveIdentity, reset, setSetting, signInByEmail, staff, stubGoogle, useIdentity } from './helpers'
import { inContext, rows, saveKey, setModule } from '../../../../../tests/integration/helpers'
import { offered, received } from '../../../../../tests/fixtures/modules/rehearse/server/contributions/core.calendar-consent/calendars'
import { CalendarConsentLost, calendarAccess, calendarConsentReady, revokeCalendarConsent } from '../../../server/identity/calendar-consent'

beforeAll(useIdentity)
afterAll(leaveIdentity)
beforeEach(reset)

const GOOGLE_CLIENT = 'client-cal.apps.googleusercontent.com'
const MS_CLIENT = '00000000-aaaa-4bbb-8ccc-000000000048'
const TENANT = '6f1a2b3c-4d5e-4f60-8a7b-9c0d1e2f3a4b'
const FREEBUSY = 'https://www.googleapis.com/auth/calendar.freebusy'
const SETTINGS = ['core.sign-in.google', 'core.sign-in.google-client-id', 'core.sign-in.microsoft', 'core.sign-in.microsoft-client-id', 'core.sign-in.microsoft-tenants']

function idToken(claims: Record<string, unknown>): string {
  const part = (value: unknown) => btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  return `${part({ alg: 'RS256' })}.${part(claims)}.signature`
}
const exp = () => Math.floor(Date.now() / 1000) + 600 // not-policy: an ID token ten minutes from expiry

async function setUpGoogle(): Promise<void> {
  await setSetting('core.sign-in.google-client-id', GOOGLE_CLIENT)
  await saveKey('CORE_GOOGLE_CLIENT_SECRET', 'test-google-secret')
}
async function setUpMicrosoft(): Promise<void> {
  await setSetting('core.sign-in.microsoft-client-id', MS_CLIENT)
  await setSetting('core.sign-in.microsoft-tenants', [TENANT])
  await saveKey('CORE_MICROSOFT_CLIENT_SECRET', 'test-microsoft-secret')
}

const START = (provider: string) => `/api/core/calendar-consent/${provider}?for=rehearse.calendars&back=${encodeURIComponent('/members/calendars')}`

/** Starts the consent, lets the provider answer the code swap with `answer`, and follows the callback. */
async function consent(browser: Browser, provider: 'google' | 'microsoft', answer: (at: URL) => Record<string, unknown>, status = 200) {
  const start = await browser.get(START(provider))
  expect(start.status).toBe(302)
  const at = new URL(start.headers.get('location')!)
  let tokenRequest: URLSearchParams | undefined
  stubGoogle(async (url, init) => {
    tokenRequest = new URLSearchParams(String(init?.body))
    return Response.json(answer(at), { status })
  })
  const back = await browser.get(`/api/core/calendar-consent/${provider}/callback?code=abc&state=${encodeURIComponent(at.searchParams.get('state')!)}`)
  return { at, back, location: back.headers.get('location'), tokenRequest }
}

const googleAnswer = (subject: string, scope = `openid ${FREEBUSY}`) => (at: URL) => ({
  access_token: 'access-1', refresh_token: 'refresh-google-1', scope, token_type: 'Bearer', expires_in: 3599,
  id_token: idToken({ iss: 'https://accounts.google.com', aud: GOOGLE_CLIENT, exp: exp(), nonce: at.searchParams.get('nonce'), sub: subject }),
})

beforeEach(async () => {
  await setModule('occupancy', true)
  await setModule('rehearse', true)
  received.length = 0
  offered.clear()
  offered.add('google').add('microsoft')
})
afterEach(async () => {
  for (const key of SETTINGS) await clearSetting(key)
  await saveKey('CORE_GOOGLE_CLIENT_SECRET', null)
  await saveKey('CORE_MICROSOFT_CLIENT_SECRET', null)
})

describe('whether a provider can be asked (ID-48)', () => {
  it('is ready once the client id and secret are saved, whether or not its sign-in is switched on', async () => {
    await inContext(async () => expect(await calendarConsentReady('google')).toBe(false))
    await setSetting('core.sign-in.google-client-id', GOOGLE_CLIENT)
    await inContext(async () => expect(await calendarConsentReady('google')).toBe(false))
    await saveKey('CORE_GOOGLE_CLIENT_SECRET', 'test-google-secret')
    await inContext(async () => {
      expect(await calendarConsentReady('google')).toBe(true)
      expect(await calendarConsentReady('microsoft')).toBe(false)
    })
  })

  it('shows the second redirect URI to register on the Google and Microsoft cards only', async () => {
    const admin = await staff()
    await grantDirectly(admin.accountId, ['core.identity-settings.manage'])
    const cards = (await admin.browser.get('/api/core/sign-in-providers')).body.providers as { id: string, calendarCallbackUrl?: string }[]
    expect(Object.fromEntries(cards.map(c => [c.id, c.calendarCallbackUrl]))).toEqual({
      google: 'https://test/api/core/calendar-consent/google/callback',
      microsoft: 'https://test/api/core/calendar-consent/microsoft/callback',
      oidc: undefined,
    })
  })
})

describe('asking Google (ID-48)', () => {
  beforeEach(setUpGoogle)

  it('only a signed-in person starts it, for themselves', async () => {
    expect((await new Browser().get(START('google'))).status).toBe(401)
  })

  it('asks for free/busy alone, offline, with PKCE, and never for an organisation', async () => {
    const browser = new Browser()
    await signInByEmail(browser)
    const start = await browser.get(START('google'))
    const at = new URL(start.headers.get('location')!)
    expect(`${at.origin}${at.pathname}`).toBe('https://accounts.google.com/o/oauth2/v2/auth')
    expect(at.searchParams.get('scope')).toBe(`openid ${FREEBUSY}`)
    expect(at.searchParams.get('access_type')).toBe('offline')
    expect(at.searchParams.get('prompt')).toContain('consent')
    expect(at.searchParams.get('code_challenge_method')).toBe('S256')
    expect(at.searchParams.get('redirect_uri')).toBe('https://test/api/core/calendar-consent/google/callback')
    expect(at.searchParams.has('hd')).toBe(false)
    expect(at.searchParams.has('include_granted_scopes')).toBe(false)
  })

  it('hands the module a sealed refresh token and signs nobody in', async () => {
    const browser = new Browser()
    const accountId = await signInByEmail(browser)
    const subject = `g-cal-${crypto.randomUUID()}`
    const { location, tokenRequest } = await consent(browser, 'google', googleAnswer(subject))
    expect(location).toBe('/members/calendars?connected=google')
    expect(tokenRequest?.get('code_verifier')).toBeTruthy()
    expect(tokenRequest?.get('redirect_uri')).toBe('https://test/api/core/calendar-consent/google/callback')
    expect(received).toHaveLength(1)
    expect(received[0]).toMatchObject({ accountId, provider: 'google', subject })
    expect(received[0]!.token).not.toContain('refresh-google-1')
    await inContext(async () => expect(await openSpecial(received[0]!.token)).toBe('refresh-google-1'))
    expect(await rows('SELECT 1 FROM core_federated_identities WHERE subject = ?', subject)).toEqual([])
    expect((await browser.get('/api/core/me')).body.account.id).toBe(accountId)
  })

  it('works while Google sign-in is switched off, and a signed-out browser gets nothing', async () => {
    await clearSetting('core.sign-in.google')
    const browser = new Browser()
    await signInByEmail(browser)
    expect((await consent(browser, 'google', googleAnswer(`g-cal-${crypto.randomUUID()}`))).location).toBe('/members/calendars?connected=google')
    const stranger = new Browser()
    expect((await stranger.get('/api/core/calendar-consent/google/callback?code=abc&state=x')).headers.get('location')).toBe('/sign-in')
    expect((await stranger.get('/api/core/me')).body.signedIn).toBe(false)
  })

  it('refuses when the person unticks the calendar, gives no refresh token, or cancels', async () => {
    const browser = new Browser()
    await signInByEmail(browser)
    expect((await consent(browser, 'google', googleAnswer('g-x', 'openid'))).location).toBe('/members/calendars?consent=core.calendar-consent.not-granted')
    expect((await consent(browser, 'google', at => ({ ...googleAnswer('g-y')(at), refresh_token: undefined }))).location).toBe('/members/calendars?consent=core.calendar-consent.failed')
    await browser.get(START('google'))
    expect((await browser.get('/api/core/calendar-consent/google/callback?error=access_denied&state=x')).headers.get('location')).toBe('/members/calendars?consent=core.calendar-consent.cancelled')
    expect(received).toEqual([])
  })

  it('refuses a forged state, a wrong audience, and a callback in another account', async () => {
    const browser = new Browser()
    await signInByEmail(browser)
    await browser.get(START('google'))
    expect((await browser.get('/api/core/calendar-consent/google/callback?code=abc&state=forged')).headers.get('location')).toBe('/members/calendars?consent=core.calendar-consent.failed')
    expect((await consent(browser, 'google', at => ({ ...googleAnswer('g-z')(at), id_token: idToken({ iss: 'https://accounts.google.com', aud: 'someone-else', exp: exp(), nonce: at.searchParams.get('nonce'), sub: 'g-z' }) }))).location).toBe('/members/calendars?consent=core.calendar-consent.failed')

    const start = await browser.get(START('google'))
    const state = new URL(start.headers.get('location')!).searchParams.get('state')!
    const cookie = browser.cookies.get('__Host-proscenium-consent')!
    const other = new Browser()
    await signInByEmail(other)
    other.cookies.set('__Host-proscenium-consent', cookie)
    stubGoogle(async () => Response.json(googleAnswer('g-w')(new URL(start.headers.get('location')!))))
    expect((await other.get(`/api/core/calendar-consent/google/callback?code=abc&state=${state}`)).headers.get('location')).toBe('/members/calendars?consent=core.calendar-consent.failed')
    expect(received).toEqual([])
  })

  it('is not offered when the module does not offer it, the module is off, or the provider is not set up', async () => {
    const browser = new Browser()
    await signInByEmail(browser)
    offered.delete('google')
    expect((await browser.get(START('google'))).status).toBe(403)
    offered.add('google')
    expect((await browser.get('/api/core/calendar-consent/google?for=nobody.calendars&back=/')).status).toBe(404)
    expect((await browser.get('/api/core/calendar-consent/oidc?for=rehearse.calendars&back=/')).status).toBe(404)
    await setModule('rehearse', false)
    expect((await browser.get(START('google'))).status).toBe(404)
    await setModule('rehearse', true)
    await saveKey('CORE_GOOGLE_CLIENT_SECRET', null)
    expect((await browser.get(START('google'))).status).toBe(503)
  })
})

describe('asking Microsoft (ID-48)', () => {
  beforeEach(setUpMicrosoft)

  it('asks for Calendars.ReadBasic offline through the sign-in authority, and keys by tenant and object id', async () => {
    const browser = new Browser()
    const accountId = await signInByEmail(browser)
    const oid = `obj-${crypto.randomUUID()}`
    const { at, location } = await consent(browser, 'microsoft', at => ({
      access_token: 'access-ms', refresh_token: 'refresh-ms-1', scope: 'https://graph.microsoft.com/Calendars.ReadBasic openid', token_type: 'Bearer', expires_in: 3599,
      id_token: idToken({ iss: `https://login.microsoftonline.com/${TENANT}/v2.0`, aud: MS_CLIENT, exp: exp(), nonce: at.searchParams.get('nonce'), tid: TENANT, oid, sub: 'per-app' }),
    }))
    expect(`${at.origin}${at.pathname}`).toBe(`https://login.microsoftonline.com/${TENANT}/oauth2/v2.0/authorize`)
    expect(at.searchParams.get('scope')).toBe('openid offline_access https://graph.microsoft.com/Calendars.ReadBasic')
    expect(location).toBe('/members/calendars?connected=microsoft')
    expect(received[0]).toMatchObject({ accountId, provider: 'microsoft', subject: `${TENANT}:${oid}` })
  })
})

describe('using and revoking a consent (ID-48)', () => {
  it('swaps the refresh token for an access token, keeping a rotated one sealed', async () => {
    await setUpGoogle()
    await setUpMicrosoft()
    let sent: URLSearchParams | undefined
    stubGoogle(async (url, init) => {
      sent = new URLSearchParams(String(init?.body))
      return url.startsWith('https://login.microsoftonline.com/')
        ? Response.json({ access_token: 'ms-access', refresh_token: 'refresh-ms-2', expires_in: 3599 })
        : Response.json({ access_token: 'g-access', expires_in: 3599 })
    })
    await inContext(async () => {
      expect(await calendarAccess('google', (await sealSpecial('refresh-google-1'))!)).toEqual({ accessToken: 'g-access', token: null })
      expect(sent?.get('grant_type')).toBe('refresh_token')
      expect(sent?.get('refresh_token')).toBe('refresh-google-1')
      expect(sent?.get('client_secret')).toBe('test-google-secret')
      const ms = await calendarAccess('microsoft', (await sealSpecial('refresh-ms-1'))!)
      expect(ms.accessToken).toBe('ms-access')
      expect(await openSpecial(ms.token)).toBe('refresh-ms-2')
      expect(sent?.get('scope')).toBe('offline_access https://graph.microsoft.com/Calendars.ReadBasic')
    })
  })

  it('says the consent is lost when the provider refuses the refresh token', async () => {
    await setUpGoogle()
    stubGoogle(async () => Response.json({ error: 'invalid_grant' }, { status: 400 }))
    await inContext(async () => {
      await expect(calendarAccess('google', (await sealSpecial('gone'))!)).rejects.toBeInstanceOf(CalendarConsentLost)
    })
    stubGoogle(async () => new Response('down', { status: 503 }))
    await inContext(async () => {
      const failure = await calendarAccess('google', (await sealSpecial('gone'))!).catch(e => e)
      expect(failure).toBeInstanceOf(Error)
      expect(failure).not.toBeInstanceOf(CalendarConsentLost)
    })
  })

  it('revokes at Google, counts an already revoked token as done, and throws for the reconcile otherwise', async () => {
    await setUpGoogle()
    let revoked: string | null = null
    stubGoogle(async (url, init) => {
      if (url !== 'https://oauth2.googleapis.com/revoke') return new Response('unexpected', { status: 500 })
      revoked = new URLSearchParams(String(init?.body)).get('token')
      return revoked === 'already' ? Response.json({ error: 'invalid_token' }, { status: 400 }) : new Response('', { status: 200 })
    })
    await inContext(async () => {
      expect(await revokeCalendarConsent('google', (await sealSpecial('refresh-google-1'))!)).toBe('revoked')
      expect(revoked).toBe('refresh-google-1')
      expect(await revokeCalendarConsent('google', (await sealSpecial('already'))!)).toBe('revoked')
    })
    stubGoogle(async () => new Response('down', { status: 503 }))
    await inContext(async () => {
      await expect(revokeCalendarConsent('google', (await sealSpecial('refresh-google-1'))!)).rejects.toThrow()
    })
  })

  it('has nothing to call at Microsoft: deleting the token is the revoke', async () => {
    await setUpMicrosoft()
    let called = false
    stubGoogle(async () => {
      called = true
      return new Response('', { status: 200 })
    })
    await inContext(async () => expect(await revokeCalendarConsent('microsoft', (await sealSpecial('refresh-ms-1'))!)).toBe('forgotten'))
    expect(called).toBe(false)
  })
})
