// Membership's steps on "Get your theatre ready" (MEM-45): "Choose how members are verified" is done
// when every open scheme has its verifier set up, whether a list, a staff check, a domain or none
// (week review ruling 19, 10 December 2026), not only once a list exists.
import { beforeAll, describe, expect, it } from 'vitest'
import { inContext, rows } from '../../../../tests/integration/helpers'
import firstScheme from '../../server/contributions/core.setup-step/first-scheme'
import verification from '../../server/contributions/core.setup-step/verification-list'
import { ready, scheme } from './stage'

beforeAll(ready)

const done = () => inContext(() => verification.done())
const open = (id: string, verifier: string | null, config: object | null = null) =>
  rows('UPDATE membership_schemes SET state = \'open\', verifier = ?, verifier_config = ? WHERE id = ?', verifier, config ? JSON.stringify(config) : null, id)

describe('choosing how members are verified (ruling 19)', () => {
  it('is to do until a scheme is open, then done when every open scheme\'s verifier is set up', async () => {
    const staff = await scheme()
    expect(await done()).toBe(false)
    await open(staff, 'membership.staff')
    expect(await inContext(() => firstScheme.done())).toBe(true)
    expect(await done()).toBe(true)

    const listed = await scheme()
    await open(listed, 'membership.list', { listId: 'mvl_gone' })
    expect(await done()).toBe(false)
    await open(listed, null)
    expect(await done()).toBe(true)

    const domain = await scheme()
    await open(domain, 'membership.email-domain', { domains: [] })
    expect(await done()).toBe(false)
    await open(domain, 'membership.email-domain', { domains: ['example.ac.uk'] })
    expect(await done()).toBe(true)
  })
})
