// COM-01, COM-02, COM-05, COM-22 and part 3's subscription moves: lists and their locks, wordings as
// versions, subscribing and leaving with a consent record each time, the merge handler and erasure.
import { beforeAll, describe, expect, it } from 'vitest'
import { createUnit, newId, type MergeRef, type UnitView } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { call, inContext, owner, rows, server, setModule } from '../../../../tests/integration/helpers'
import { eraseAccount } from '../../../core/server/identity/erasure'
import listsGet from '../../server/api/communications/lists/index.get'
import listsPost from '../../server/api/communications/lists/index.post'
import listGet from '../../server/api/communications/lists/[id].get'
import listPatch from '../../server/api/communications/lists/[id].patch'
import listArchive from '../../server/api/communications/lists/[id]/archive.post'
import listUnarchive from '../../server/api/communications/lists/[id]/unarchive.post'
import wordingPost from '../../server/api/communications/lists/[id]/wordings.post'
import settle from '../../server/contributions/core.merge-handler/settle'
import mailingListStep from '../../server/contributions/core.setup-step/mailing-list'
import { audienceSource } from '../../server/services'
import { subscribe, unsubscribe, type SubscribeInput, type UnsubscribeInput } from '../../server/subscriptions'

const handle = server({
  'GET /api/communications/lists': listsGet,
  'POST /api/communications/lists': listsPost,
  'GET /api/communications/lists/:id': listGet,
  'PATCH /api/communications/lists/:id': listPatch,
  'POST /api/communications/lists/:id/archive': listArchive,
  'POST /api/communications/lists/:id/unarchive': listUnarchive,
  'POST /api/communications/lists/:id/wordings': wordingPost,
})
const staff = owner(['communications.list.manage', 'communications.subscriber.manage'])
async function req(method: string, path: string, body?: unknown): Promise<{ status: number, body: Record<string, unknown> }> {
  const r = await call(handle, method, path, { actor: staff, body, headers: { 'idempotency-key': newId('idk') } })
  return { status: r.status, body: await r.json() as Record<string, unknown> }
}

const AT = Date.UTC(2026, 10, 29, 12)
async function account(name: string): Promise<string> {
  const id = newId('acc')
  await rows('INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, ?, \'self\', ?, ?)', id, name, AT, AT)
  return id
}
const run = <T>(fn: (unit: UnitView) => Promise<T> | T) => inContext(async () => {
  const unit = createUnit()
  const out = await fn(unit.view())
  await unit.commit()
  return out
})
const join = (input: Omit<SubscribeInput, 'locale'> & { locale?: string }) => run(unit => subscribe(unit, { locale: 'en-GB', ...input }))
const leave = (input: UnsubscribeInput) => run(unit => unsubscribe(unit, input))
const code = (p: Promise<unknown>) => p.then(() => 'none', e => (e as { code?: string }).code)

let n = 0
async function list(fields: Record<string, unknown> = {}, wording = true): Promise<string> {
  const r = await req('POST', '/api/communications/lists', { key: `list-${++n}`, name: `List ${n}`, side: 'audience', joinMode: 'open', ...fields })
  expect(r.status).toBe(200)
  const id = r.body.listId as string
  if (wording) expect((await req('POST', `/api/communications/lists/${id}/wordings`, { text: 'Send me news of shows.' })).status).toBe(200)
  return id
}
const sub = async (listId: string, accountId: string) => (await rows<{ state: string, account_id: string | null, set_aside_account_id: string | null, unsubscribe_reason: string | null, unsubscribed_at: number | null, confirm_token_hash: string | null }>(
  'SELECT * FROM communications_subscriptions WHERE list_id = ? AND (account_id = ? OR set_aside_account_id = ?)', listId, accountId, accountId))[0]
const records = (listId: string) => rows<{ action: string, source: string, account_id: string | null, email: string | null, wording_id: string | null, statement: string | null }>(
  'SELECT action, source, account_id, email, wording_id, statement FROM communications_consent_records WHERE list_id = ? ORDER BY rowid', listId)

beforeAll(async () => {
  resetRateLimits()
  await setModule('communications', true)
})

describe('lists and wordings (COM-01, COM-02)', () => {
  it('makes a list, refuses a key twice and an open audience list on any basis but consent', async () => {
    const id = await list({}, false)
    // "Get your theatre ready" counts the list once it has its consent wording.
    expect(await inContext(() => mailingListStep.done())).toBe(false)
    expect((await req('POST', `/api/communications/lists/${id}/wordings`, { text: 'Send me news of shows.' })).status).toBe(200)
    expect(await inContext(() => mailingListStep.done())).toBe(true)
    expect((await req('POST', '/api/communications/lists', { key: `list-${n}`, name: 'Again', side: 'audience', joinMode: 'open' })).body.code).toBe('communications.list.key-taken')
    expect((await req('POST', '/api/communications/lists', { key: 'not ok', name: 'Bad', side: 'audience', joinMode: 'open' })).status).toBe(422)
    expect((await req('POST', '/api/communications/lists', { key: 'no-basis', name: 'Bad', side: 'audience', joinMode: 'open', basis: 'existing-customer' })).body.code).toBe('communications.list.basis')
    expect((await req('POST', '/api/communications/lists', { key: 'no-source', name: 'Bad', side: 'members', joinMode: 'automatic', basis: 'membership' })).body.code).toBe('communications.list.source')
    const all = (await req('GET', '/api/communications/lists')).body.lists as { id: string, counts: object }[]
    expect(all.find(l => l.id === id)).toMatchObject({ counts: { pending: 0, subscribed: 0, unsubscribed: 0 } })
  })

  it('answers the languages a wording may be in: the site\'s, and any a wording is in already', async () => {
    const id = await list()
    expect((await req('GET', `/api/communications/lists/${id}`)).body.languages).toEqual(['en-GB'])
    expect((await req('POST', `/api/communications/lists/${id}/wordings`, { text: 'Anfon newyddion.', locale: 'cy' })).status).toBe(200)
    expect((await req('GET', `/api/communications/lists/${id}`)).body.languages).toEqual(['en-GB', 'cy'])
  })

  it('says whether the viewer may make a list, so New list shows only to them', async () => {
    expect((await req('GET', '/api/communications/lists')).body.canManage).toBe(true)
    const reader = await call(handle, 'GET', '/api/communications/lists', { actor: owner(['communications.list.read']) })
    expect(reader.status).toBe(200)
    expect((await reader.json() as { canManage: boolean }).canManage).toBe(false)
  })

  it('versions a wording per locale and shows the newest', async () => {
    const id = await list()
    expect((await req('POST', `/api/communications/lists/${id}/wordings`, { text: 'Send me news, please.' })).status).toBe(200)
    expect((await req('POST', `/api/communications/lists/${id}/wordings`, { text: 'Anfon newyddion.', locale: 'cy' })).status).toBe(200)
    const { wordings } = (await req('GET', `/api/communications/lists/${id}`)).body as { wordings: { locale: string, version: number, text: string }[] }
    expect(wordings).toEqual([
      expect.objectContaining({ locale: 'cy', version: 1 }),
      expect.objectContaining({ locale: 'en-GB', version: 2, text: 'Send me news, please.' }),
      expect.objectContaining({ locale: 'en-GB', version: 1 }),
    ])
  })

  it('locks side and basis once anyone has joined, and archives once', async () => {
    const id = await list()
    const ada = await account('Ada Locked')
    expect((await req('PATCH', `/api/communications/lists/${id}`, { name: 'Renamed', side: 'members' })).status).toBe(200)
    expect((await req('PATCH', `/api/communications/lists/${id}`, { name: 'Renamed', side: 'audience' })).status).toBe(200)
    await join({ listId: id, subject: { accountId: ada }, source: 'account' })
    expect((await req('GET', `/api/communications/lists/${id}`)).body.locked).toBe(true)
    expect((await req('PATCH', `/api/communications/lists/${id}`, { name: 'Renamed', side: 'members' })).body.code).toBe('communications.list.locked')
    expect((await req('PATCH', `/api/communications/lists/${id}`, { name: 'Renamed again' })).status).toBe(200)
    expect((await req('POST', `/api/communications/lists/${id}/archive`)).status).toBe(200)
    expect((await req('POST', `/api/communications/lists/${id}/archive`)).body.code).toBe('communications.list.not-active')
    expect(await code(join({ listId: id, subject: { accountId: await account('Ben Late') }, source: 'account' }))).toBe('communications.list.not-active')
  })

  it('unarchives an archived list once, so people can join it again (COM-01)', async () => {
    const id = await list()
    expect((await req('POST', `/api/communications/lists/${id}/unarchive`)).body.code).toBe('communications.list.not-archived')
    expect((await req('POST', `/api/communications/lists/${id}/archive`)).status).toBe(200)
    expect((await req('POST', `/api/communications/lists/${id}/unarchive`)).status).toBe(200)
    expect((await req('POST', `/api/communications/lists/${id}/unarchive`)).body.code).toBe('communications.list.not-archived')
    expect(((await req('GET', `/api/communications/lists/${id}`)).body.list as { state: string }).state).toBe('active')
    expect(await rows('SELECT action FROM core_audit WHERE record_type = \'communications.list\' AND record_id = ? AND action = \'state\' ORDER BY rowid', id)).toHaveLength(2)
    await join({ listId: id, subject: { accountId: await account('Cleo Back') }, source: 'account' })
  })
})

describe('subscribing and leaving (part 3, COM-05)', () => {
  it('subscribes a signed-in account at once and records the wording it agreed to', async () => {
    const id = await list()
    const ada = await account('Ada Account')
    expect(await join({ listId: id, subject: { accountId: ada }, source: 'account' })).toMatchObject({ state: 'subscribed', moved: true })
    expect(await join({ listId: id, subject: { accountId: ada }, source: 'account' })).toMatchObject({ state: 'subscribed', moved: false })
    const [record] = await records(id)
    expect(record).toMatchObject({ action: 'granted', source: 'account', account_id: ada })
    expect(record!.wording_id).toMatch(/^cwd_/)
    expect(await records(id)).toHaveLength(1)
  })

  it('asks an unproved address to confirm, storing only the token\'s hash', async () => {
    const id = await list()
    const result = await join({ listId: id, subject: { email: 'Visitor@Example.org' }, source: 'signup' })
    expect(result.state).toBe('pending')
    expect(result.confirmToken).toBeTruthy()
    const [row] = await rows<{ email: string, confirm_token_hash: string, confirm_expires_at: number }>('SELECT email, confirm_token_hash, confirm_expires_at FROM communications_subscriptions WHERE list_id = ?', id)
    expect(row).toMatchObject({ email: 'visitor@example.org' })
    expect(row!.confirm_token_hash).not.toBe(result.confirmToken)
    expect(await records(id)).toEqual([expect.objectContaining({ action: 'requested', source: 'signup', email: 'visitor@example.org' })])
  })

  it('needs a wording on a consent list, accounts on a members\' list, and staff to say how consent was given', async () => {
    const bare = await list({}, false)
    expect(await code(join({ listId: bare, subject: { accountId: await account('Ann Bare') }, source: 'account' }))).toBe('communications.list.no-wording')
    const members = await list({ side: 'members', basis: 'membership' }, false)
    expect(await code(join({ listId: members, subject: { email: 'someone@example.org' }, source: 'signup' }))).toBe('communications.list.members-only')
    expect((await join({ listId: members, subject: { accountId: await account('Mo Member') }, source: 'account' })).state).toBe('subscribed')
    const open = await list()
    const cal = await account('Cal Staffadd')
    expect(await code(join({ listId: open, subject: { accountId: cal }, source: 'staff', staffId: staff.accountId }))).toBe('communications.subscriber.statement')
    expect((await join({ listId: open, subject: { accountId: cal }, source: 'staff', staffId: staff.accountId, statement: 'Asked at the box office on 28 November.' })).state).toBe('subscribed')
    const staffOnly = await list({ joinMode: 'staff-only' })
    expect(await code(join({ listId: staffOnly, subject: { accountId: cal }, source: 'account' }))).toBe('communications.list.staff-only')
  })

  it('always lets someone leave, and only lets the person rejoin an audience list', async () => {
    const id = await list()
    const dee = await account('Dee Leaver')
    await join({ listId: id, subject: { accountId: dee }, source: 'account' })
    expect(await leave({ listId: id, subject: { accountId: dee }, reason: 'link' })).toBe(true)
    expect(await leave({ listId: id, subject: { accountId: dee }, reason: 'link' })).toBe(false)
    expect(await sub(id, dee)).toMatchObject({ state: 'unsubscribed', unsubscribe_reason: 'link' })
    expect(await code(join({ listId: id, subject: { accountId: dee }, source: 'staff', staffId: staff.accountId, statement: 'Asked again.' }))).toBe('communications.subscriber.rejoin')
    expect((await join({ listId: id, subject: { accountId: dee }, source: 'account' })).state).toBe('subscribed')
    expect((await records(id)).map(r => r.action)).toEqual(['granted', 'withdrawn', 'granted'])
  })

  it('writes an opt-out row for someone leaving an automatic list they were never on', async () => {
    const roleId = newId('rol')
    await rows('INSERT INTO core_roles (id, key, name, fixed, opens_members_area, needs_managed_identity, expiry_rule, created_at) VALUES (?, ?, \'Ushers\', 0, 1, 0, \'none\', ?)', roleId, `ushers-${roleId.slice(-6)}`, AT)
    const id = await list({ side: 'members', joinMode: 'automatic', basis: 'membership', sourceKey: 'communications.role-holders', sourceParams: { role: roleId } }, false)
    const eve = await account('Eve Optout')
    expect(await code(join({ listId: id, subject: { accountId: eve }, source: 'account' }))).toBe('communications.list.automatic')
    expect(await leave({ listId: id, subject: { accountId: eve }, reason: 'account' })).toBe(true)
    expect(await sub(id, eve)).toMatchObject({ state: 'unsubscribed' })
  })

  it('offers a list\'s subscribed people as an audience on the list\'s side', async () => {
    const id = await list({ side: 'members', basis: 'membership' }, false)
    const [fay, gil] = [await account('Fay Source'), await account('Gil Source')]
    await join({ listId: id, subject: { accountId: fay }, source: 'account' })
    await join({ listId: id, subject: { accountId: gil }, source: 'account' })
    await leave({ listId: id, subject: { accountId: gil }, reason: 'account' })
    const out = await inContext(async () => {
      const source = await audienceSource('communications.list-subscribers')
      return { side: await source.sideOf!({ list: id }), count: await source.count({ list: id }), page: await source.page({ list: id }, null) }
    })
    expect(out).toEqual({ side: 'members', count: 1, page: { subjects: [{ accountId: fay }], next: null } })
  })
})

async function mergeRef(survivorId: string, mergedAccountId: string): Promise<MergeRef> {
  const id = newId('mrg')
  await rows('INSERT INTO core_account_merges (id, survivor_id, merged_account_id, started_by, performed_by, performed_at, undo_until) VALUES (?, ?, ?, \'staff\', ?, ?, ?) RETURNING id', id, survivorId, mergedAccountId, survivorId, AT, AT + 30 * 86_400_000)
  return { mergeId: id, survivorId, mergedAccountId }
}

describe('merging two accounts (R-34, COM-22)', () => {
  it('keeps the stricter state on the survivor, sets the other row aside, and undoes without reviving anything', async () => {
    const [both, eitherOff, subPending, other] = [await list(), await list(), await list(), await list()]
    const [keep, lose] = [await account('Kim Survivor'), await account('Kim Duplicate')]
    for (const l of [both, eitherOff, subPending]) await join({ listId: l, subject: { accountId: keep }, source: 'account' })
    await join({ listId: both, subject: { accountId: lose }, source: 'account' })
    await join({ listId: eitherOff, subject: { accountId: lose }, source: 'account' })
    await leave({ listId: eitherOff, subject: { accountId: lose }, reason: 'link' })
    await rows('INSERT INTO communications_subscriptions (id, list_id, account_id, locale, side, state, source, confirm_token_hash, confirm_expires_at, created_at, updated_at) VALUES (?, ?, ?, \'en-GB\', \'audience\', \'pending\', \'signup\', ?, ?, ?, ?) RETURNING id',
      newId('csub'), subPending, lose, `hash-${lose}`, AT + 86_400_000, AT, AT)
    await join({ listId: other, subject: { accountId: lose }, source: 'account' })

    const ref = await mergeRef(keep, lose)
    await run(unit => settle.merge(unit, ref))
    await run(unit => settle.merge(unit, ref)) // a repeat finds no shared list
    expect(await sub(eitherOff, keep)).toMatchObject({ state: 'unsubscribed', unsubscribe_reason: 'link' })
    expect(await sub(both, keep)).toMatchObject({ state: 'subscribed' })
    expect(await sub(subPending, keep)).toMatchObject({ state: 'subscribed', confirm_token_hash: null })
    for (const l of [both, eitherOff, subPending]) expect(await sub(l, lose)).toMatchObject({ account_id: null, set_aside_account_id: lose })
    expect(await sub(other, lose)).toMatchObject({ account_id: lose, set_aside_account_id: null })
    expect((await records(eitherOff)).filter(r => r.source === 'merge')).toEqual([expect.objectContaining({ action: 'withdrawn', account_id: keep })])
    // The move now meets no (list, account) twice.
    await rows('UPDATE communications_subscriptions SET account_id = ? WHERE account_id = ? RETURNING id', keep, lose)
    await rows('UPDATE communications_subscriptions SET account_id = ? WHERE list_id = ? AND account_id = ? RETURNING id', lose, other, keep)

    // The survivor leaves one more list after the merge; the undo keeps that unsubscribe on both.
    await leave({ listId: both, subject: { accountId: keep }, reason: 'account' })
    expect(await run(unit => settle.undo!(unit, ref))).toEqual({ notRestored: 2, reason: 'communications.merge.unsubscribe-stood' })
    expect(await run(unit => settle.undo!(unit, ref))).toEqual({ notRestored: 0 })
    expect(await sub(both, lose)).toMatchObject({ account_id: lose, set_aside_account_id: null, state: 'unsubscribed', unsubscribe_reason: 'account' })
    expect(await sub(eitherOff, lose)).toMatchObject({ account_id: lose, state: 'unsubscribed', unsubscribe_reason: 'link' })
    expect(await sub(subPending, lose)).toMatchObject({ account_id: lose, state: 'pending' })
    expect(await sub(eitherOff, keep)).toMatchObject({ state: 'unsubscribed' })
    expect((await records(both)).filter(r => r.source === 'merge-undo').map(r => r.action).sort()).toEqual(['granted', 'withdrawn'])
  })
})

describe('erasure (COM-22)', () => {
  it('deletes the person\'s subscriptions, by account and by verified address, and keeps consent records as a count', async () => {
    const id = await list()
    const hal = await account('Hal Erased')
    await rows('INSERT INTO core_account_emails (id, account_id, address, verified_at, added_by, created_at) VALUES (?, ?, ?, ?, \'self\', ?) RETURNING id', newId('aem'), hal, 'hal.erased@example.org', AT, AT)
    await join({ listId: id, subject: { accountId: hal }, source: 'account' })
    const other = await list()
    await join({ listId: other, subject: { email: 'hal.erased@example.org' }, source: 'staff', staffId: staff.accountId, statement: 'Hal asked at the bar.' })
    await inContext(async () => eraseAccount(hal))
    expect(await rows('SELECT id FROM communications_subscriptions WHERE list_id IN (?, ?)', id, other)).toEqual([])
    const kept = [...await records(id), ...await records(other)]
    expect(kept).toHaveLength(2)
    // The account id stays, pointing at the anonymised account: the platform's tombstone.
    expect(kept.map(r => [r.account_id, r.email])).toEqual([[hal, null], [null, null]])
    expect(kept.find(r => r.statement)?.statement).toBe('[removed]')
  })
})
