// Applications (V1 to V4, J3, J6, A1, A3): a scheme checked by staff waits in their queue until
// somebody passes or declines it; an email-domain scheme passes at once for a verified address at
// the domain, or once the applicant verifies one (MEM-19); nobody checks their own; the applicant can withdraw.
import { beforeAll, describe, expect, it } from 'vitest'
import { createUnit, newId } from '#kit'
import { deliver, inContext, person, rows } from '../../../../tests/integration/helpers'
import { NOV_17, applicant, ready, req, scheme } from './stage'

beforeAll(ready)

async function checked(fields: Record<string, unknown>, lengths?: number[]) {
  const id = await scheme({}, lengths)
  const patched = await req('PATCH', `/api/membership/schemes/${id}`, fields)
  expect(patched.status, JSON.stringify(patched.body)).toBe(200)
  const opened = await req('POST', `/api/membership/schemes/${id}/state`, { to: 'open' })
  expect(opened.status, JSON.stringify(opened.body)).toBe(200)
  return id
}
const queue = async () => (await req('GET', '/api/membership/applications')).body.applications as { id: string, accountName: string, reason: string, lengthOptionId: string | null, lengths: { id: string, name: string }[] }[]

describe('a scheme checked by staff', () => {
  it('waits in the queue, returns the same application on a second try, and becomes a member when passed', async () => {
    const id = await checked({ verifier: 'membership.staff' })
    const ada = await applicant('Ada Lovelace')
    const applied = await req('POST', `/api/membership/schemes/${id}/join`, {}, ada)
    expect(applied.body).toMatchObject({ pending: true, waiting: 'staff-check' })
    expect((await req('POST', `/api/membership/schemes/${id}/join`, {}, ada)).body.membershipId).toBe(applied.body.membershipId)
    expect((await req('GET', '/api/membership/mine', undefined, ada)).body).toMatchObject({ number: null, applications: [{ id: applied.body.membershipId, waiting: 'staff' }], memberships: [] })
    expect((await queue()).find(a => a.id === applied.body.membershipId)).toMatchObject({ accountName: 'Ada Lovelace', reason: 'staff-check' })

    const passed = await req('POST', `/api/membership/applications/${applied.body.membershipId}/decide`, { outcome: 'pass', note: 'Seen her card' })
    expect(passed.body, JSON.stringify(passed.body)).toMatchObject({ state: 'active', startsOn: '2026-11-17', endsOn: '2027-11-16' })
    const mine = (await req('GET', '/api/membership/mine', undefined, ada)).body
    expect(mine.memberships).toHaveLength(1)
    expect(mine.number).not.toBeNull()
    expect((await queue()).some(a => a.id === applied.body.membershipId)).toBe(false)
    expect((await req('POST', `/api/membership/applications/${applied.body.membershipId}/decide`, { outcome: 'decline' })).body.code).toBe('membership.application.changed')
  })

  it('is declined for good, and the person may apply again', async () => {
    const id = await checked({ verifier: 'membership.staff' })
    const alan = await applicant('Alan Turing')
    const first = (await req('POST', `/api/membership/schemes/${id}/join`, {}, alan)).body.membershipId
    expect((await req('POST', `/api/membership/applications/${first}/decide`, { outcome: 'decline' })).body).toEqual({ state: 'declined' })
    const again = await req('POST', `/api/membership/schemes/${id}/join`, {}, alan)
    expect(again.body.membershipId).not.toBe(first)
  })

  it('cannot be passed by the applicant, or without membership.membership.verify', async () => {
    const id = await checked({ verifier: 'membership.staff' })
    const self = await applicant('Grace Hopper')
    const officer = person(['membership.membership.verify'], { accountId: self.accountId, reassertedAt: NOV_17 })
    const membershipId = (await req('POST', `/api/membership/schemes/${id}/join`, {}, self)).body.membershipId
    expect((await req('POST', `/api/membership/applications/${membershipId}/decide`, { outcome: 'pass' }, officer)).status).toBe(403)
    expect((await req('POST', `/api/membership/applications/${membershipId}/decide`, { outcome: 'pass' }, person(['membership.membership.view']))).status).toBe(403)
  })

  it('can be withdrawn by the applicant before it is passed (J6)', async () => {
    const id = await checked({ verifier: 'membership.staff' })
    const kath = await applicant('Katherine Johnson')
    const membershipId = (await req('POST', `/api/membership/schemes/${id}/join`, {}, kath)).body.membershipId
    expect((await req('POST', `/api/membership/mine/${membershipId}/withdraw`, {}, person([]))).status).toBe(404)
    expect((await req('POST', `/api/membership/mine/${membershipId}/withdraw`, {}, kath)).body).toEqual({ state: 'ended' })
    expect((await req('GET', '/api/membership/mine', undefined, kath)).body.applications).toEqual([])
  })
})

describe('passing with another length (D10)', () => {
  it('starts the membership for the length staff chose, and refuses a length with an end date', async () => {
    const id = await checked({ verifier: 'membership.staff' }, [12, 36])
    const kit = await applicant('Kit Lengths')
    const offered = (await req('GET', '/api/membership/schemes', undefined, kit)).body.schemes.find((x: { id: string }) => x.id === id).options as { id: string, count: number }[]
    const applied = await req('POST', `/api/membership/schemes/${id}/join`, { lengthOptionId: offered.find(o => o.count === 12)!.id }, kit)
    const waiting = (await queue()).find(a => a.id === applied.body.membershipId)!
    expect(waiting.lengths.map(o => o.name)).toEqual(['12 months', '36 months'])
    const longer = waiting.lengths.find(o => o.name === '36 months')!.id
    expect(waiting.lengthOptionId).not.toBe(longer)

    const decide = (body: Record<string, unknown>) => req('POST', `/api/membership/applications/${applied.body.membershipId}/decide`, { outcome: 'pass', ...body })
    expect((await decide({ lengthOptionId: longer, endsOn: '2027-06-30' })).body.code).toBe('membership.application.length-or-end')
    expect((await decide({ lengthOptionId: 'mlo_nothere' })).body.code).toBe('membership.option.unknown')
    expect((await decide({ lengthOptionId: longer })).body).toMatchObject({ state: 'active', startsOn: '2026-11-17', endsOn: '2029-11-16' })
  })
})

describe('a scheme checked by email domain', () => {
  it('cannot open without a domain, and passes at once for a verified address at it', async () => {
    const id = await scheme()
    await req('PATCH', `/api/membership/schemes/${id}`, { verifier: 'membership.email-domain' })
    expect((await req('POST', `/api/membership/schemes/${id}/state`, { to: 'open' })).body.code).toBe('membership.scheme.needs-verifier-domains')
    await req('PATCH', `/api/membership/schemes/${id}`, { domains: ['Nottingham.ac.uk'] })
    expect((await req('POST', `/api/membership/schemes/${id}/state`, { to: 'open' })).status).toBe(200)

    const outsider = await applicant('Outsider', 'someone@example.org')
    expect((await req('POST', `/api/membership/schemes/${id}/join`, {}, outsider)).body).toMatchObject({ code: 'membership.join.no-address-at-domain', reason: 'This membership is for people with an address at nottingham.ac.uk.' })
    const student = await applicant('Student', 'psxab1@nottingham.ac.uk')
    expect((await req('POST', `/api/membership/schemes/${id}/join`, {}, student)).body).toMatchObject({ pending: false, endsOn: '2027-11-16' })
  })

  it('waits for an address when asked, out of staff\'s queue, and goes ahead once one at the domain is verified', async () => {
    const id = await checked({ verifier: 'membership.email-domain', domains: ['nottingham.ac.uk'] })
    const later = await applicant('Later Student', 'later@example.org')
    const waiting = await req('POST', `/api/membership/schemes/${id}/join`, { awaitAddress: true }, later)
    expect(waiting.body, JSON.stringify(waiting.body)).toMatchObject({ pending: true, waiting: 'needs-address' })
    const m = waiting.body.membershipId as string
    expect((await req('POST', `/api/membership/schemes/${id}/join`, {}, later)).body).toMatchObject({ membershipId: m, waiting: 'needs-address' })
    expect((await req('GET', '/api/membership/mine', undefined, later)).body.applications).toMatchObject([{ id: m, waiting: 'address' }])
    expect((await queue()).some(a => a.id === m)).toBe(false)
    // The applicant's own step, so it expires if they never verify one (J5).
    expect((await rows<{ expires_at: number | null }>('SELECT expires_at FROM membership_memberships WHERE id = ?', m))[0]!.expires_at).not.toBeNull()

    // An address elsewhere changes nothing; one at the domain finishes the join without a second visit.
    await verify(later.accountId, 'later@elsewhere.org')
    expect(await rows('SELECT state FROM membership_memberships WHERE id = ?', m)).toEqual([{ state: 'pending' }])
    await verify(later.accountId, 'later@nottingham.ac.uk')
    expect(await rows('SELECT state, starts_on, ends_on, expires_at FROM membership_memberships WHERE id = ?', m)).toEqual([{ state: 'active', starts_on: '2026-11-17', ends_on: '2027-11-16', expires_at: null }])
  })
})

/** Adds a verified address to the account and says so, as Identity does when its link is followed. */
async function verify(accountId: string, address: string): Promise<void> {
  const emailId = newId('aem')
  await rows('INSERT INTO core_account_emails (id, account_id, address, verified_at, added_by, created_at) VALUES (?, ?, ?, ?, \'self\', ?) RETURNING id', emailId, accountId, address, NOV_17, NOV_17)
  await inContext(async () => {
    const unit = createUnit()
    unit.announce('core.account-email.verified', { accountId, emailId }, { record: ['core.account', accountId] })
    await unit.commit()
  })
  await deliver()
}
