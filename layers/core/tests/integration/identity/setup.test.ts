// First-run setup makes the first Owner (ID-37), and only once, and records the theatre's details.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { Authenticator } from './authenticator'
import { Browser, SETUP_CODE, SETUP_THEATRE, address, env, leaveIdentity, reset, setUpOwner, useIdentity } from './helpers'
import { rows } from '../../../../../tests/integration/helpers'
import { localDateOf, nowMs } from '#kit/clock'

beforeAll(useIdentity)
afterAll(leaveIdentity)
beforeEach(reset)

const mutableEnv = env as unknown as Record<string, unknown>

describe('first-run setup (ID-37)', () => {
  it('starts only for whoever holds the setup code, compared whole', async () => {
    const browser = new Browser()
    const wrong = await browser.post('/api/core/setup/start', { setupCode: 'a guess', name: 'Ivan Intruder', address: address(), theatre: SETUP_THEATRE })
    expect(wrong.status).toBe(403)
    expect(wrong.body).toMatchObject({ code: 'core.setup.setup-code-wrong', fields: { setupCode: 'core.setup.setup-code-wrong' } })
    expect((await browser.post('/api/core/setup/start', { name: 'Ivan Intruder', address: address(), theatre: SETUP_THEATRE })).body.code).toBe('core.setup.setup-code-wrong')
    expect((await browser.post('/api/core/setup/start', { setupCode: SETUP_CODE.slice(0, -1), name: 'Ivan Intruder', address: address(), theatre: SETUP_THEATRE })).body.code).toBe('core.setup.setup-code-wrong')
    expect(await rows('SELECT id FROM core_accounts')).toEqual([])
  })

  it('names the secret to set when the site has no setup code, and starts nothing', async () => {
    const kept = mutableEnv.CORE_SETUP_CODE
    delete mutableEnv.CORE_SETUP_CODE
    try {
      const browser = new Browser()
      expect((await browser.get('/api/core/setup')).body).toMatchObject({ needed: true, codeSet: false })
      const refused = await browser.post('/api/core/setup/start', { setupCode: SETUP_CODE, name: 'Olive Owner', address: address(), theatre: SETUP_THEATRE })
      expect(refused.status).toBe(409)
      expect(refused.body).toMatchObject({ code: 'core.setup.code-not-set' })
      expect(refused.body.remedy).toContain('CORE_SETUP_CODE')
    }
    finally {
      mutableEnv.CORE_SETUP_CODE = kept
    }
  })

  it('will not finish without a passkey, or without a recovery code typed back', async () => {
    const browser = new Browser()
    const device = new Authenticator()
    const asked = (await browser.get('/api/core/setup')).body
    expect(asked).toMatchObject({ needed: true, codeSet: true })
    expect(asked.timeZones).toContain('Europe/London')
    expect(asked.countries).toContain('GB')
    const start = await browser.post('/api/core/setup/start', { setupCode: SETUP_CODE, name: 'Olive Owner', address: address(), theatre: SETUP_THEATRE })
    expect(start.status).toBe(200)
    expect((await browser.post('/api/core/setup/finish', { code: 'abcde-fghjk' })).body.code).toBe('core.setup.passkey-needed')
    const passkey = await browser.post('/api/core/setup/passkey', { response: await device.create(start.body.options) })
    expect(passkey.body.recoveryCodes).toHaveLength(10)
    expect((await browser.post('/api/core/setup/finish', { code: 'abcde-fghjk' })).body.code).toBe('core.setup.code-wrong')
    expect(await rows('SELECT id FROM core_accounts')).toEqual([])
  })

  it('asks for the theatre with the Owner, and refuses a time zone or country not on the list', async () => {
    const browser = new Browser()
    const missing = await browser.post('/api/core/setup/start', { setupCode: SETUP_CODE, name: 'Olive Owner', address: address() })
    expect(missing.status).toBe(422)
    const wrong = await browser.post('/api/core/setup/start', { setupCode: SETUP_CODE, name: 'Olive Owner', address: address(), theatre: { name: 'The Rep', timeZone: 'Mars/Olympus', country: 'XX', contactEmail: 'not an address' } })
    expect(wrong.status).toBe(422)
    expect(Object.keys(wrong.body.fields)).toEqual(expect.arrayContaining(['theatre.timeZone', 'theatre.country', 'theatre.contactEmail']))
  })

  it('makes one Owner with a passkey, saved recovery codes and a strong session; then cannot run again', async () => {
    const browser = new Browser()
    const device = new Authenticator()
    const ownerId = await setUpOwner(browser, device)
    const me = await browser.get('/api/core/me')
    expect(me.body).toMatchObject({ signedIn: true, session: { assurance: 'strong' }, passkeys: 1 })
    // The Owner, fixed, and core's preset roles, which the theatre owns from then on (FH-4).
    expect(await rows('SELECT key, fixed FROM core_roles ORDER BY fixed DESC, key')).toEqual([{ key: 'owner', fixed: 1 }, { key: 'access-coordinator', fixed: 0 }])
    expect(await rows('SELECT account_id, granted_by FROM core_grants')).toEqual([{ account_id: ownerId, granted_by: ownerId }])
    expect(await rows('SELECT count(*) AS n FROM core_recovery_codes WHERE account_id = ?', ownerId)).toEqual([{ n: 10 }])
    // The theatre's details from the second step are saved with the Owner.
    const saved = await rows<{ key: string, value: string }>("SELECT key, value FROM core_settings WHERE key IN ('core.site.name', 'core.locale.time-zone', 'core.organisation.country') ORDER BY key")
    expect(saved.map(r => [r.key, JSON.parse(r.value)])).toEqual([['core.locale.time-zone', 'UTC'], ['core.organisation.country', 'GB'], ['core.site.name', 'The Test Theatre']])
    // The archive starts on the day of setup, in the theatre's zone.
    const archiveFrom = await rows<{ value: string }>("SELECT value FROM core_settings WHERE key = 'public-site.archive.from'")
    expect(archiveFrom.map(r => JSON.parse(r.value))).toEqual([localDateOf(nowMs(), 'UTC')])

    expect((await browser.get('/api/core/setup')).body).toEqual({ needed: false })
    const again = await new Browser().post('/api/core/setup/start', { name: 'Ivan Intruder', address: address(), theatre: SETUP_THEATRE })
    expect(again.status).toBe(409)
    expect(again.body.code).toBe('core.setup.done')
    // Once there is an Owner the setup code opens nothing.
    expect((await new Browser().post('/api/core/setup/start', { setupCode: SETUP_CODE, name: 'Ivan Intruder', address: address(), theatre: SETUP_THEATRE })).body.code).toBe('core.setup.done')
  })
})
