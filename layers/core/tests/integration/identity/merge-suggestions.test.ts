// Merge suggestions (ID-49): staff who may merge see pairs that may be one person, with reasons and
// never the matching values; "not the same person" hides a pair, Undo brings it back, and nothing merges.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { Browser, env, grantDirectly, leaveIdentity, reset, signInByEmail, staff, unclaimedAccount, useIdentity } from './helpers'
import { rows } from '../../../../../tests/integration/helpers'

beforeAll(useIdentity)
afterAll(leaveIdentity)
beforeEach(reset)

async function merger() {
  const desk = await staff()
  await grantDirectly(desk.accountId, ['core.account.merge'])
  return desk
}

let serial = 0
/** A claimed account and a guest one with one name and one phone number written two ways. */
async function twoOfOnePerson() {
  serial++
  const name = `Imogen Q${'u'.repeat(serial)}ince`
  const claimedId = await signInByEmail(new Browser())
  const guestId = await unclaimedAccount()
  await env.DB.batch([
    env.DB.prepare('UPDATE core_accounts SET name = ?, phone = ? WHERE id = ?').bind(name, `07700 9${String(serial).padStart(5, '0')}`, claimedId),
    env.DB.prepare('UPDATE core_accounts SET name = ?, phone = ? WHERE id = ?').bind(name.toUpperCase(), `+44 7700 9${String(serial).padStart(5, '0')}`, guestId),
  ])
  return { claimedId, guestId }
}

const suggestionsFor = async (browser: Browser, accountId: string) => (await browser.get(`/api/core/accounts/merge-suggestions?accountId=${accountId}`)).body.suggestions as { keep: { id: string }, merge: { id: string }, band: string, reasons: string[] }[]

describe('merge suggestions (ID-49)', () => {
  it('suggests the pair, keeping the claimed account, with reasons but not the values', async () => {
    const desk = await merger()
    const { claimedId, guestId } = await twoOfOnePerson()
    const answer = await desk.browser.get(`/api/core/accounts/merge-suggestions?accountId=${guestId}`)
    expect(answer.status).toBe(200)
    expect(answer.body.suggestions).toHaveLength(1)
    expect(answer.body.suggestions[0]).toMatchObject({ keep: { id: claimedId, claimed: true }, merge: { id: guestId, claimed: false }, band: 'strong', reasons: ['same-phone', 'same-name'] })
    expect(JSON.stringify(answer.body)).not.toContain('7700')
    // Only a suggestion: both accounts are still their own.
    expect(await rows('SELECT merged_into_id FROM core_account_merges m JOIN core_accounts a ON a.id = m.merged_account_id WHERE a.id IN (?, ?)', claimedId, guestId)).toEqual([])
  })

  it('needs the merge ability', async () => {
    const { guestId } = await twoOfOnePerson()
    const desk = await staff()
    await grantDirectly(desk.accountId, ['core.account.read'])
    expect((await desk.browser.get(`/api/core/accounts/merge-suggestions?accountId=${guestId}`)).status).toBe(403)
    expect((await desk.browser.post('/api/core/accounts/merge-suggestions/dismiss', { accountIds: [guestId, guestId] })).status).toBe(403)
  })

  it('hides a pair staff say is two people, audited by id, and Undo brings it back', async () => {
    const desk = await merger()
    const { claimedId, guestId } = await twoOfOnePerson()
    expect((await desk.browser.post('/api/core/accounts/merge-suggestions/dismiss', { accountIds: [guestId, claimedId] })).status).toBe(200)
    // Saying it twice changes nothing.
    expect((await desk.browser.post('/api/core/accounts/merge-suggestions/dismiss', { accountIds: [claimedId, guestId] })).status).toBe(200)
    expect(await suggestionsFor(desk.browser, guestId)).toEqual([])
    const [a, b] = [claimedId, guestId].sort()
    expect(await rows('SELECT account_a_id, account_b_id, dismissed_by FROM core_merge_dismissals WHERE account_a_id = ?', a)).toEqual([{ account_a_id: a, account_b_id: b, dismissed_by: desk.accountId }])
    const audits = await rows<{ action: string, detail: string }>('SELECT action, detail FROM core_audit WHERE record_id = ? AND actor_account_id = ? ORDER BY rowid', a, desk.accountId)
    expect(audits.map(r => [r.action, JSON.parse(r.detail).otherAccountId])).toContainEqual(['create', b])

    expect((await desk.browser.post('/api/core/accounts/merge-suggestions/restore', { accountIds: [guestId, claimedId] })).status).toBe(200)
    expect(await suggestionsFor(desk.browser, guestId)).toHaveLength(1)
  })

  it('refuses a pair of one account, and an account merged away', async () => {
    const desk = await merger()
    const { claimedId, guestId } = await twoOfOnePerson()
    expect((await desk.browser.post('/api/core/accounts/merge-suggestions/dismiss', { accountIds: [guestId, guestId] })).body.code).toBe('core.merge-suggestion.same-account')
    expect((await desk.browser.post('/api/core/accounts/merge', { survivorId: claimedId, mergedAccountId: guestId })).status).toBe(200)
    expect(await suggestionsFor(desk.browser, claimedId)).toEqual([])
    expect((await desk.browser.post('/api/core/accounts/merge-suggestions/dismiss', { accountIds: [guestId, claimedId] })).status).toBe(404)
  })
})
