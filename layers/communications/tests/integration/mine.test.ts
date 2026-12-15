// COM-06 and the sign-up component's lists: a signed-in person's own lists in My account, a side at a
// time, with lists joined signed out under an address now verified on the account.
import { beforeAll, describe, expect, it } from 'vitest'
import { createUnit, newId } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { call, inContext, owner, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import listsPost from '../../server/api/communications/lists/index.post'
import wordingPost from '../../server/api/communications/lists/[id]/wordings.post'
import signupGet from '../../server/api/communications/signup.get'
import mineGet from '../../server/api/communications/mine/index.get'
import minePut from '../../server/api/communications/mine/[listId].put'
import leavePost from '../../server/api/communications/mine/addresses/[id]/leave.post'
import { sourceIncludes } from '../../server/sources'
import { subscribe } from '../../server/subscriptions'
import type { MyListsView } from '../../shared/views'

const handle = server({
  'POST /api/communications/lists': listsPost,
  'POST /api/communications/lists/:id/wordings': wordingPost,
  'GET /api/communications/signup': signupGet,
  'GET /api/communications/mine': mineGet,
  'PUT /api/communications/mine/:listId': minePut,
  'POST /api/communications/mine/addresses/:id/leave': leavePost,
})
const staff = owner(['communications.list.manage'])
async function req(method: string, path: string, body?: unknown, actor: object = staff) {
  const r = await call(handle, method, path, { actor: actor as never, body, headers: { 'idempotency-key': newId('idk') } })
  return { status: r.status, body: await r.json() as Record<string, unknown> }
}

let n = 0
async function list(side: 'audience' | 'members', joinMode = 'open'): Promise<{ id: string, key: string, name: string }> {
  const key = `mine-${++n}-${Date.now() % 100_000}`
  const r = await req('POST', '/api/communications/lists', { key, name: `Mine ${n}`, side, joinMode, ...(side === 'members' ? { basis: 'consent' } : {}) })
  expect(r.status, JSON.stringify(r.body)).toBe(200)
  const id = r.body.listId as string
  await req('POST', `/api/communications/lists/${id}/wordings`, { text: `Send me list ${n}.` })
  return { id, key, name: `Mine ${n}` }
}
async function account(address: string): Promise<string> {
  const id = newId('acc')
  await rows('INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, ?, \'self\', ?, ?)', id, 'Reader', Date.now(), Date.now())
  await rows('INSERT INTO core_account_emails (id, account_id, address, verified_at, added_by, created_at) VALUES (?, ?, ?, ?, \'self\', ?)', newId('aem'), id, address, Date.now(), Date.now())
  return id
}
const as = (accountId: string) => person([], { accountId })
const mine = async (accountId: string) => (await req('GET', '/api/communications/mine', undefined, as(accountId))).body as unknown as MyListsView

beforeAll(async () => {
  resetRateLimits()
  await setModule('communications', true)
})

describe('the sign-up component\'s lists', () => {
  it('names each open list with its wording, and refuses one that cannot be joined', async () => {
    const news = await list('audience')
    const r = await req('GET', `/api/communications/signup?lists=${news.key}`, undefined, { kind: 'anonymous' })
    expect(r.body).toEqual({ lists: [{ key: news.key, name: news.name, description: null, side: 'audience', wording: `Send me list ${n}.` }] })
    const closed = await list('audience', 'staff-only')
    expect((await req('GET', `/api/communications/signup?lists=${closed.key}`, undefined, { kind: 'anonymous' })).body.code).toBe('communications.signup.unknown-list')
  })
})

describe('My account\'s mailing lists (COM-06)', () => {
  it('shows an audience-only account the audience side only, and joins and leaves with no email', async () => {
    const news = await list('audience')
    const members = await list('members')
    const accountId = await account(`mine${++n}@example.org`)
    const view = await mine(accountId)
    expect(view.sides.map(s => s.side)).toEqual(['audience'])
    expect(view.sides[0]!.lists.find(l => l.listId === news.id)).toMatchObject({ state: null, canJoin: true })
    expect(JSON.stringify(view)).not.toContain(members.id)

    expect((await req('PUT', `/api/communications/mine/${news.id}`, { on: true }, as(accountId))).status).toBe(200)
    expect((await mine(accountId)).sides[0]!.lists.find(l => l.listId === news.id)).toMatchObject({ state: 'subscribed' })
    expect((await req('PUT', `/api/communications/mine/${news.id}`, { on: false }, as(accountId))).status).toBe(200)
    expect((await req('PUT', `/api/communications/mine/${news.id}`, { on: true }, as(accountId))).status).toBe(200)
    expect((await req('PUT', `/api/communications/mine/${members.id}`, { on: true }, as(accountId))).body.code).toBe('communications.list.not-found')
  })

  it('shows a list joined signed out with a verified address, and leaves it', async () => {
    const news = await list('audience')
    const address = `joined${++n}@example.org`
    await inContext(async () => {
      const unit = createUnit()
      await subscribe(unit.view(), { listId: news.id, subject: { email: address }, locale: 'en-GB', source: 'signup', proved: true })
      await unit.commit()
    })
    const accountId = await account(address)
    const [line] = (await mine(accountId)).sides[0]!.addresses.filter(a => a.listId === news.id)
    expect(line).toMatchObject({ address, name: news.name })
    expect((await req('POST', `/api/communications/mine/addresses/${line!.subscriptionId}/leave`, {}, as(await account(`other${n}@example.org`)))).status).toBe(404)
    expect((await req('POST', `/api/communications/mine/addresses/${line!.subscriptionId}/leave`, {}, as(accountId))).status).toBe(200)
    expect((await rows<{ state: string }>('SELECT state FROM communications_subscriptions WHERE id = ?', line!.subscriptionId))[0]).toEqual({ state: 'unsubscribed' })
    expect((await mine(accountId)).sides[0]!.addresses).toHaveLength(0)
  })

  it('refuses someone signed out', async () => {
    expect((await req('GET', '/api/communications/mine', undefined, { kind: 'anonymous' })).status).toBe(401)
  })
})

describe('automatic lists in My account (COM-29)', () => {
  async function automaticOver(news: { id: string }): Promise<string> {
    const r = await req('POST', '/api/communications/lists', { key: `auto-${++n}-${Date.now() % 100_000}`, name: `Automatic ${n}`, side: 'audience', joinMode: 'automatic', sourceKey: 'communications.list-subscribers', sourceParams: { list: news.id } })
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    return r.body.listId as string
  }

  it('shows an automatic list to someone its source chooses, and opts out and back in', async () => {
    const news = await list('audience')
    const autoId = await automaticOver(news)
    const reader = await account(`auto-${n}@example.org`)
    const outsider = await account(`outside-${n}@example.org`)
    expect((await req('PUT', `/api/communications/mine/${news.id}`, { on: true }, as(reader))).status).toBe(200)
    const line = async (accountId: string) => (await mine(accountId)).sides[0]!.lists.find(l => l.listId === autoId)
    expect(await line(reader)).toMatchObject({ state: 'subscribed', automatic: true, canJoin: true, wording: null })
    expect(await line(outsider)).toBeUndefined()

    expect((await req('PUT', `/api/communications/mine/${autoId}`, { on: false }, as(reader))).status).toBe(200)
    expect(await line(reader)).toMatchObject({ state: 'unsubscribed', automatic: true })
    expect((await req('PUT', `/api/communications/mine/${autoId}`, { on: true }, as(reader))).status).toBe(200)
    expect(await line(reader)).toMatchObject({ state: 'subscribed' })
    expect(await rows('SELECT 1 FROM communications_subscriptions WHERE list_id = ? AND account_id = ?', autoId, reader)).toEqual([])
    const records = await rows<{ action: string }>('SELECT action FROM communications_consent_records WHERE list_id = ? AND account_id = ? ORDER BY created_at, rowid', autoId, reader)
    expect(records.map(r => r.action)).toEqual(['withdrawn', 'granted'])
  })

  it('asks a source with no answer of its own by walking its pages', async () => {
    const walked = { page: async (_p: unknown, cursor: string | null) => cursor ? { subjects: [{ accountId: 'acc_b' }], next: null } : { subjects: [{ email: 'x@example.org' }, { accountId: 'acc_a' }], next: 'acc_a' } }
    const source = walked as unknown as Parameters<typeof sourceIncludes>[0]
    expect(await sourceIncludes(source, {}, 'acc_b')).toBe(true)
    expect(await sourceIncludes(source, {}, 'acc_c')).toBe(false)
  })
})
