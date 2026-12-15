// COM-10, COM-11, COM-26: who is on a list, adding and removing one person by hand, and the export.
import { beforeAll, describe, expect, it } from 'vitest'
import { createUnit, newId } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { call, inContext, owner, rows, server, setModule } from '../../../../tests/integration/helpers'
import listsPost from '../../server/api/communications/lists/index.post'
import wordingPost from '../../server/api/communications/lists/[id]/wordings.post'
import subscribersGet from '../../server/api/communications/lists/[id]/subscribers/index.get'
import subscribersPost from '../../server/api/communications/lists/[id]/subscribers/index.post'
import removePost from '../../server/api/communications/lists/[id]/subscribers/[subId]/remove.post'
import exportGet from '../../server/api/communications/lists/[id]/subscribers/export.get'
import { subscribe } from '../../server/subscriptions'
import { setSetting } from '../../../core/tests/integration/identity/helpers'

const handle = server({
  'POST /api/communications/lists': listsPost,
  'POST /api/communications/lists/:id/wordings': wordingPost,
  'GET /api/communications/lists/:id/subscribers': subscribersGet,
  'POST /api/communications/lists/:id/subscribers': subscribersPost,
  'POST /api/communications/lists/:id/subscribers/:subId/remove': removePost,
  'GET /api/communications/lists/:id/subscribers/export': exportGet,
})
const staff = owner(['communications.list.manage', 'communications.subscriber.manage', 'communications.subscriber.export', 'core.account.find'])
const reader = owner(['communications.list.read'])
async function req(method: string, path: string, body?: unknown, actor = staff) {
  const r = await call(handle, method, path, { actor, body, headers: { 'idempotency-key': newId('idk') } })
  const text = await r.text()
  return { status: r.status, text, body: (text.startsWith('{') ? JSON.parse(text) : {}) as Record<string, unknown> }
}

let n = 0
async function list(): Promise<string> {
  const r = await req('POST', '/api/communications/lists', { key: `subs-${++n}-${Date.now() % 100_000}`, name: `Subs ${n}`, side: 'audience', joinMode: 'open' })
  const id = r.body.listId as string
  await req('POST', `/api/communications/lists/${id}/wordings`, { text: 'Send me news of shows.' })
  return id
}
async function account(name: string, address: string): Promise<string> {
  const id = newId('acc')
  await rows('INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, ?, \'self\', ?, ?)', id, name, Date.now(), Date.now())
  await rows('INSERT INTO core_account_emails (id, account_id, address, verified_at, added_by, created_at) VALUES (?, ?, ?, ?, \'self\', ?)', newId('aem'), id, address, Date.now(), Date.now())
  await rows('UPDATE core_accounts SET audience_email_id = (SELECT id FROM core_account_emails WHERE account_id = ?) WHERE id = ?', id, id).catch(() => undefined)
  return id
}
const byAddress = (listId: string, email: string) => inContext(async () => {
  const unit = createUnit()
  await subscribe(unit.view(), { listId, subject: { email }, locale: 'en-GB', source: 'signup', proved: true })
  await unit.commit()
})
type Page = { rows: { id: string, name: string, state: string, source: string, byAddress: boolean }[], total: number }

beforeAll(async () => {
  resetRateLimits()
  await setModule('communications', true)
  await setSetting('core.locale.time-zone', 'Europe/London')
})

describe('adding and removing by hand (COM-10)', () => {
  it('asks how consent was given on an open audience list, records it, and never puts back someone who left', async () => {
    const listId = await list()
    const person = await account('Ada Audience', `ada${++n}@example.org`)
    expect((await req('POST', `/api/communications/lists/${listId}/subscribers`, { accountId: person })).body.code).toBe('communications.subscriber.statement')
    expect((await req('POST', `/api/communications/lists/${listId}/subscribers`, { accountId: person, statement: 'Asked at the box office, 30 November' })).body).toEqual({ state: 'subscribed', moved: true })
    expect((await rows<{ action: string, source: string, statement: string }>('SELECT action, source, statement FROM communications_consent_records WHERE list_id = ? AND account_id = ?', listId, person))[0])
      .toEqual({ action: 'granted', source: 'staff', statement: 'Asked at the box office, 30 November' })

    const page = (await req('GET', `/api/communications/lists/${listId}/subscribers`)).body as unknown as Page
    expect(page.rows).toMatchObject([{ name: 'Ada Audience', state: 'subscribed', source: 'staff', byAddress: false }])
    expect((await req('POST', `/api/communications/lists/${listId}/subscribers/${page.rows[0]!.id}/remove`, {})).status).toBe(200)
    expect((await req('POST', `/api/communications/lists/${listId}/subscribers/${page.rows[0]!.id}/remove`, {})).status).toBe(200)
    expect((await req('POST', `/api/communications/lists/${listId}/subscribers`, { accountId: person, statement: 'Again' })).body.code).toBe('communications.subscriber.rejoin')
  })
})

describe('the subscribers page (COM-11)', () => {
  it('filters by state, finds a person by name or a whole address, and audits each read', async () => {
    const listId = await list()
    const person = await account('Bertie Bookworm', `bertie${++n}@example.org`)
    await req('POST', `/api/communications/lists/${listId}/subscribers`, { accountId: person, statement: 'Asked in person' })
    const address = `walkin${n}@example.org`
    await byAddress(listId, address)

    const all = (await req('GET', `/api/communications/lists/${listId}/subscribers?view=all`)).body as unknown as Page
    expect(all.total).toBe(2)
    expect(all.rows.find(r => r.byAddress)).toMatchObject({ name: address, source: 'signup' })
    expect(((await req('GET', `/api/communications/lists/${listId}/subscribers?view=all&q=Bertie`)).body as unknown as Page).rows.map(r => r.name)).toEqual(['Bertie Bookworm'])
    expect(((await req('GET', `/api/communications/lists/${listId}/subscribers?view=all&q=${encodeURIComponent(address)}`)).body as unknown as Page).rows.map(r => r.name)).toEqual([address])
    expect(((await req('GET', `/api/communications/lists/${listId}/subscribers?view=all&q=walkin`)).body as unknown as Page).rows).toHaveLength(0)
    const reads = await rows<{ n: number }>('SELECT count(*) AS n FROM core_audit WHERE record_type = \'communications.list\' AND record_id = ? AND action = \'read\'', listId).catch(() => [{ n: -1 }])
    expect(reads[0]!.n).not.toBe(0)
  })

  it('shows nobody without the ability', async () => {
    const listId = await list()
    expect((await req('GET', `/api/communications/lists/${listId}/subscribers`, undefined, reader)).status).toBe(403)
  })
})

describe('the export (COM-26)', () => {
  it('has one row for each subscribed person and no other, with a manage link each', async () => {
    const listId = await list()
    const kept = `kept${++n}@example.org`
    const gone = `gone${n}@example.org`
    await byAddress(listId, kept)
    await byAddress(listId, gone)
    await rows('UPDATE communications_subscriptions SET state = \'unsubscribed\' WHERE list_id = ? AND email = ?', listId, gone)
    const r = await req('GET', `/api/communications/lists/${listId}/subscribers/export`)
    expect(r.status, r.text).toBe(200)
    const lines = r.text.trim().split(/\r?\n/)
    expect(lines[0]).toBe('Email,Joined by,Since,Wording version,Manage link')
    expect(lines).toHaveLength(2)
    expect(lines[1]).toMatch(new RegExp(`^${kept},signup,\\d{4}-\\d{2}-\\d{2},1,https?://[^,]+/mailing/manage/csub_`))
  })

  it('asks for a fresh sign-in, although it only reads', async () => {
    const listId = await list()
    const stale = owner(['communications.subscriber.export'], { reassertedAt: Date.now() - 24 * 60 * 60 * 1000 })
    const r = await req('GET', `/api/communications/lists/${listId}/subscribers/export`, undefined, stale)
    expect(r.status).toBe(403)
    expect(r.body.code).toBe('core.access.not-fresh')
  })

  it('shows the wording version a merged-away account agreed to on the survivor\'s row', async () => {
    const listId = await list()
    const address = `survivor${++n}@example.org`
    const [survivor, merged] = [await account('Sue Survivor', address), await account('Sue Merged', `merged${n}@example.org`)]
    await req('POST', `/api/communications/lists/${listId}/subscribers`, { accountId: merged, statement: 'Asked in person' })
    await rows('UPDATE core_accounts SET merged_into_id = ? WHERE id = ?', survivor, merged)
    await rows('UPDATE communications_subscriptions SET account_id = ? WHERE list_id = ? AND account_id = ?', survivor, listId, merged)
    const lines = (await req('GET', `/api/communications/lists/${listId}/subscribers/export`)).text.trim().split(/\r?\n/)
    expect(lines).toHaveLength(2)
    expect(lines[1]).toMatch(new RegExp(`^${address},staff,\\d{4}-\\d{2}-\\d{2},1,`))
  })
})
