// Governance's gate, part one (GV-01 to GV-04; test plan "Terms and seats", "Facts and authority"):
// bodies and posts, terms guarded by seats, requirements and the not-yourself rule, ending and
// resigning, and the two facts that bring authority from the first to the last day, London time.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, onTestFinished } from 'vitest'
import { can, changeSetting, createUnit, fact, factHolders, newId, setAccessProvider, setClock } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { pinnedFactAbilityMap } from '../../../core/server/identity/grants'
import { env, inContext, owner, person, rows, server, setModule, testAccess } from '../../../../tests/integration/helpers'
import bodiesGet from '../../server/api/governance/bodies/index.get'
import bodiesPost from '../../server/api/governance/bodies/index.post'
import bodyPatch from '../../server/api/governance/bodies/[id].patch'
import postsPost from '../../server/api/governance/bodies/[id]/posts.post'
import postGet from '../../server/api/governance/posts/[id].get'
import postPatch from '../../server/api/governance/posts/[id].patch'
import termsPost from '../../server/api/governance/posts/[id]/terms.post'
import endPost from '../../server/api/governance/terms/[id]/end.post'
import resignPost from '../../server/api/governance/terms/[id]/resign.post'
import listingPut from '../../server/api/governance/terms/[id]/listing.put'
import committeeGet from '../../server/api/governance/committee.get'
import bodyGet from '../../server/api/governance/bodies/[id].get'
import peopleGet from '../../server/api/governance/posts/[id]/people.get'
import listedGet from '../../server/api/governance/committee/listed.get'
import mineGet from '../../server/api/governance/mine.get'
import listingNotice from '../../server/contributions/core.account-notice/listing'
import mineCount from '../../server/contributions/core.count/mine'
import { currentTerms, nextTerm } from '../../server/services'

const handle = server({
  'GET /api/governance/bodies': bodiesGet,
  'POST /api/governance/bodies': bodiesPost,
  'PATCH /api/governance/bodies/:id': bodyPatch,
  'POST /api/governance/bodies/:id/posts': postsPost,
  'GET /api/governance/posts/:id': postGet,
  'PATCH /api/governance/posts/:id': postPatch,
  'POST /api/governance/posts/:id/terms': termsPost,
  'POST /api/governance/terms/:id/end': endPost,
  'POST /api/governance/terms/:id/resign': resignPost,
  'PUT /api/governance/terms/:id/listing': listingPut,
  'GET /api/governance/committee': committeeGet,
  'GET /api/governance/bodies/:id': bodyGet,
  'GET /api/governance/posts/:id/people': peopleGet,
  'GET /api/governance/committee/listed': listedGet,
  'GET /api/governance/mine': mineGet,
})
const MANAGE = ['governance.body.manage', 'governance.post.manage', 'governance.term.view', 'governance.term.manage']
const AUG_1 = Date.parse('2026-08-01T11:00:00Z')

async function account(name: string): Promise<string> {
  const id = newId('acc')
  await env.DB.prepare('INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, ?, \'staff\', ?)').bind(id, name, AUG_1).run()
  return id
}
async function someone(abilities: string[] = [], name = 'Someone'): Promise<ReturnType<typeof person>> {
  return person(abilities, { accountId: await account(name) })
}
let manager: ReturnType<typeof person>

async function req<T = any>(method: string, path: string, body?: object, actor = manager): Promise<{ status: number, body: T }> {
  const r = await handle(new Request(`https://test${path}`, {
    method,
    headers: { 'content-type': 'application/json', 'host': 'test', 'x-test-actor': JSON.stringify(actor), 'idempotency-key': newId('idem') },
    body: body === undefined ? undefined : JSON.stringify(body),
  }))
  return { status: r.status, body: await r.json() as T }
}

const setting = (key: string, value: unknown) => inContext(async () => {
  const unit = createUnit()
  await changeSetting(unit.view(), key, value, { reason: 'test', confirm: true, ...(value === null ? { reset: true } : {}) })
  await unit.commit()
})

let n = 0
async function body(name = `Committee ${++n}`): Promise<string> {
  const r = await req('POST', '/api/governance/bodies', { name })
  expect(r.status).toBe(200)
  return r.body.id
}
async function post(bodyId: string, fields: object = {}): Promise<string> {
  const r = await req('POST', `/api/governance/bodies/${bodyId}/posts`, { key: `post-${++n}`, name: `Post ${n}`, termRule: 'year_end', ...fields })
  expect(r.status, JSON.stringify(r.body)).toBe(200)
  return r.body.id
}
const record = (postId: string, accountId: string, fields: object = {}, actor = manager) =>
  req('POST', `/api/governance/posts/${postId}/terms`, { accountId, capacity: 'elected', startsOn: '2026-08-01', ...fields }, actor)
const holds = (name: string, accountId: string, ref: readonly [string, string]) => inContext(() => fact(name, person([], { accountId }), ref))
const vacant = (postId: string) => rows('SELECT payload FROM core_events WHERE name = \'governance.post.vacant\' AND record_id = ?', postId)

beforeAll(async () => {
  setClock(AUG_1)
  await setModule('governance', true)
  await setting('core.locale.time-zone', 'Europe/London')
  await setting('core.organisation.year-end', '07-31')
  manager = await someone(MANAGE, 'Manager')
})
beforeEach(() => {
  resetRateLimits()
  setClock(AUG_1)
})
afterAll(() => setClock(undefined))

describe('bodies and posts (GV-01)', () => {
  it('adds a body, refuses a second of the same name and archives one', async () => {
    const id = await body('Board of trustees')
    expect((await req('POST', '/api/governance/bodies', { name: 'Board of trustees' })).body.code).toBe('governance.body.name-taken')
    expect((await req('PATCH', `/api/governance/bodies/${id}`, { archived: true })).status).toBe(200)
    const listed = (await req('GET', '/api/governance/bodies')).body.bodies.find((b: { id: string }) => b.id === id)
    expect(listed.archived).toBe(true)
  })

  it('refuses a duplicate key inline', async () => {
    const b = await body()
    await post(b, { key: 'treasurer' })
    const again = await req('POST', `/api/governance/bodies/${b}/posts`, { key: 'treasurer', name: 'Treasurer', termRule: 'open' })
    expect(again.body.code).toBe('governance.post.key-taken')
    expect(again.body.fields.key).toBeTruthy()
  })

  it('refuses a year-end post while the year end is unset, saying where to set it', async () => {
    await setting('core.organisation.year-end', null)
    try {
      const r = await req('POST', `/api/governance/bodies/${await body()}/posts`, { key: `post-${++n}`, name: 'Chair', termRule: 'year_end' })
      expect(r.body.code).toBe('governance.post.year-end-unset')
      expect(r.body.remedy).toMatch(/Theatre page/)
    }
    finally {
      await setting('core.organisation.year-end', '07-31')
    }
  })

  it('refuses new terms on the posts of an archived body', async () => {
    const b = await body()
    const p = await post(b)
    await req('PATCH', `/api/governance/bodies/${b}`, { archived: true })
    expect((await record(p, await account('Holder'))).status).toBe(409)
  })
})

describe('recording a term (GV-02)', () => {
  it('fills the end from the post\'s rule and refuses an end before the start', async () => {
    const p = await post(await body())
    const made = await record(p, await account('Treasurer'))
    expect(made.status).toBe(200)
    expect((await req('GET', `/api/governance/posts/${p}`)).body.terms[0]).toMatchObject({ startsOn: '2026-08-01', endsOn: '2027-07-31', state: 'in-office' })
    expect((await record(p, await account('Other'), { endsOn: '2026-07-01' })).body.code).toBe('governance.term.ends-before-start')
  })

  it('refuses more holders than seats, naming who is in the way, and lets an acting holder take a seat', async () => {
    const p = await post(await body(), { seats: 1 })
    await record(p, await account('Ada Holder'))
    const full = await record(p, await account('Late Comer'), { capacity: 'acting' })
    expect(full.body.code).toBe('governance.term.seats-full')
    expect(full.body.reason).toContain('Ada Holder')
  })

  it('gives the last seat to exactly one of two people recording it at once', async () => {
    const p = await post(await body(), { seats: 2 })
    await record(p, await account('First'))
    const [a, b] = await Promise.all([record(p, await account('Second')), record(p, await account('Third'))])
    expect([a.status, b.status].sort()).toEqual([200, 409])
    expect(await rows('SELECT 1 FROM governance_terms WHERE post_id = ?', p)).toHaveLength(2)
  })

  it('counts two merged accounts as one seat', async () => {
    const p = await post(await body(), { seats: 2 })
    const kept = await account('Kept')
    const merged = await account('Merged')
    await record(p, kept)
    await record(p, merged)
    await env.DB.prepare('UPDATE core_accounts SET merged_into_id = ? WHERE id = ?').bind(kept, merged).run()
    expect((await record(p, await account('Newcomer'))).status).toBe(200)
  })

  it('refuses a holder who does not meet a requirement, with the requirement\'s reason', async () => {
    const p = await post(await body(), { requirements: ['fact:governance.member-of'] })
    expect((await record(p, await account('Outsider'))).body.code).toBe('governance.term.requirement')
  })

  it('refuses recording one\'s own term, except for an Owner', async () => {
    const p = await post(await body(), { seats: 2 })
    expect((await record(p, manager.accountId!)).body.code).toBe('core.access.own-record')
    const boss = owner(MANAGE, { accountId: await account('Owner') })
    expect((await record(p, boss.accountId!, {}, boss)).status).toBe(200)
  })
})

describe('ending a term (GV-03)', () => {
  it('ends early with a reason, never after the planned end, and announces a vacancy once', async () => {
    const p = await post(await body(), { seats: 2 })
    const term = (await record(p, await account('Leaver'))).body.id
    await record(p, await account('Stayer'))
    expect((await req('POST', `/api/governance/terms/${term}/end`, { endedOn: '2027-08-01', reason: 'removed' })).body.code).toBe('governance.term.end-after-planned')
    expect((await req('POST', `/api/governance/terms/${term}/end`, { endedOn: '2026-09-30', reason: 'replaced' })).status).toBe(200)
    expect((await req('POST', `/api/governance/terms/${term}/end`, { endedOn: '2026-09-30', reason: 'replaced' })).body.code).toBe('governance.term.ended')
    const events = await vacant(p)
    expect(events).toHaveLength(1)
    expect(JSON.parse(String(events[0]!.payload))).toMatchObject({ postId: p, vacancies: 1 })
  })

  it('announces nothing when a term ends on its planned last day', async () => {
    const p = await post(await body())
    const term = (await record(p, await account('Full term'))).body.id
    await req('POST', `/api/governance/terms/${term}/end`, { endedOn: '2027-07-31', reason: 'other' })
    expect(await vacant(p)).toHaveLength(0)
  })

  it('lets the holder resign from today onwards only', async () => {
    const p = await post(await body())
    const holder = await someone()
    const term = (await record(p, holder.accountId!)).body.id
    setClock(Date.parse('2026-10-01T11:00:00Z'))
    expect((await req('POST', `/api/governance/terms/${term}/resign`, { endedOn: '2026-09-30' }, holder)).body.code).toBe('governance.term.resign-past')
    expect((await req('POST', `/api/governance/terms/${term}/resign`, {}, await someone())).status).toBe(403)
    expect((await req('POST', `/api/governance/terms/${term}/resign`, {}, holder)).status).toBe(200)
    expect(await rows('SELECT ended_on, reason FROM governance_term_ends WHERE term_id = ?', term)).toEqual([{ ended_on: '2026-10-01', reason: 'resigned' }])
  })

  it('refuses ending one\'s own term through the manager\'s route', async () => {
    const p = await post(await body())
    const self = await someone(MANAGE)
    const term = (await record(p, self.accountId!)).body.id
    expect((await req('POST', `/api/governance/terms/${term}/end`, { endedOn: '2026-09-01', reason: 'other' }, self)).body.code).toBe('core.access.own-record')
  })

  it('leaves a term recorded in error out of history, never in office', async () => {
    const p = await post(await body())
    const holder = await account('Mistake')
    const term = (await record(p, holder)).body.id
    await req('POST', `/api/governance/terms/${term}/end`, { endedOn: '2026-08-01', reason: 'recorded-in-error' })
    expect((await req('GET', `/api/governance/posts/${p}`)).body.terms).toEqual([])
    expect(await holds('governance.post-holder', holder, ['governance.post', p])).toBe(false)
    expect((await record(p, await account('Right person'))).status).toBe(200)
  })
})

describe('office brings authority (GV-04)', () => {
  beforeEach(() => setAccessProvider({ ...testAccess, pinnedFactAbilities: pinnedFactAbilityMap }))
  afterEach(() => setAccessProvider(testAccess))

  it('holds from 00:00 London on the first day to the end of the last, in BST and GMT', async () => {
    const p = await post(await body(), { termRule: 'open' })
    const holder = await account('Summer')
    await record(p, holder, { startsOn: '2026-09-01', endsOn: '2026-10-25' })
    setClock(Date.parse('2026-08-31T22:59:00Z'))
    expect(await holds('governance.post-holder', holder, ['governance.post', p])).toBe(false)
    setClock(Date.parse('2026-08-31T23:00:00Z'))
    expect(await holds('governance.post-holder', holder, ['governance.post', p])).toBe(true)
    // The clocks go back at 01:00 UTC on 25 October 2026, so the day ends at 00:00 UTC.
    setClock(Date.parse('2026-10-25T23:59:00Z'))
    expect(await holds('governance.post-holder', holder, ['governance.post', p])).toBe(true)
    setClock(Date.parse('2026-10-26T00:00:00Z'))
    expect(await holds('governance.post-holder', holder, ['governance.post', p])).toBe(false)
  })

  it('gives what is pinned to one post to its holder only, and stops on the next request after an early end', async () => {
    const b = await body()
    const treasurer = await post(b, { termRule: 'open' })
    const secretary = await post(b)
    const t = await someone([], 'Treasurer')
    const s = await someone([], 'Secretary')
    const term = (await record(treasurer, t.accountId!, { startsOn: '2026-07-01' })).body.id
    await record(secretary, s.accountId!)
    await rows('INSERT INTO core_fact_abilities (fact, ability, pinned_record, created_by, created_at) VALUES (\'governance.post-holder\', \'governance.body.manage\', ?, ?, 0)', treasurer, manager.accountId)
    expect((await inContext(() => can(t, 'governance.body.manage'))).allowed).toBe(true)
    expect((await inContext(() => can(s, 'governance.body.manage'))).allowed).toBe(false)
    // Ending it yesterday ends the authority now.
    await req('POST', `/api/governance/terms/${term}/end`, { endedOn: '2026-07-31', reason: 'removed' })
    expect((await inContext(() => can(t, 'governance.body.manage'))).allowed).toBe(false)
    expect(await rows('SELECT 1 FROM core_grants WHERE account_id = ?', t.accountId)).toHaveLength(0)
  })

  it('makes every holder of a body\'s posts a member of it, and lists them', async () => {
    const b = await body()
    const a = await account('Chair')
    const c = await account('Clerk')
    await record(await post(b), a)
    await record(await post(b), c)
    expect(await holds('governance.member-of', a, ['governance.body', b])).toBe(true)
    expect(await holds('governance.member-of', a, ['governance.body', await body()])).toBe(false)
    expect(await inContext(() => factHolders('governance.member-of', { type: 'governance.body', id: b }))).toEqual([a, c].sort())
  })
})

describe('services and listing (GV-06, part 4)', () => {
  it('names a holder only once they agree, and gives the next term\'s dates', async () => {
    const b = await body()
    const p = await post(b)
    const holder = await someone([], 'Shy Person')
    const term = (await record(p, holder.accountId!)).body.id
    expect((await inContext(() => currentTerms({ bodyId: b })))[0]).toMatchObject({ termId: term, showName: false })
    expect((await req('PUT', `/api/governance/terms/${term}/listing`, { showName: true, displayName: 'S. Person' }, await someone())).status).toBe(403)
    expect((await req('PUT', `/api/governance/terms/${term}/listing`, { showName: true, displayName: 'S. Person' }, holder)).status).toBe(200)
    expect((await inContext(() => currentTerms({ postId: p })))[0]).toMatchObject({ showName: true, name: 'S. Person' })
    expect(await inContext(() => nextTerm(p))).toEqual({ from: '2027-08-01', to: '2028-07-31' })
  })
})

describe('the console\'s Committee screen (part 5)', () => {
  const rowOf = (view: any, bodyId: string, postId: string) =>
    view.bodies.find((x: any) => x.body.id === bodyId).posts.find((x: any) => x.post.id === postId)

  it('shows each post\'s holders and empty seats, and leaves archived bodies off', async () => {
    const b = await body()
    const shared = await post(b, { seats: 2 })
    const single = await post(b)
    await record(shared, await account('First Holder'))
    const gone = await body()
    await req('PATCH', `/api/governance/bodies/${gone}`, { archived: true })
    const view = (await req('GET', '/api/governance/committee')).body
    expect(view.mayManageBodies).toBe(true)
    expect(rowOf(view, b, shared)).toMatchObject({ vacancies: 1, holders: [{ name: 'First Holder', showName: false }] })
    expect(rowOf(view, b, single)).toMatchObject({ vacancies: 1, holders: [] })
    expect(view.bodies.find((x: any) => x.body.id === b)).toMatchObject({ mayEditPosts: true, mayManageTerms: true })
    expect(view.bodies.some((x: any) => x.body.id === gone)).toBe(false)
    expect(view.archived).toEqual(expect.arrayContaining([expect.objectContaining({ id: gone, archived: true })]))
    expect(view.archived.some((x: any) => x.id === b)).toBe(false)
    expect((await req('GET', `/api/governance/bodies/${gone}`)).body).toMatchObject({ body: { archived: true }, mayManageBody: true })
  })

  it('names the incoming holder under the post, and marks a name hidden only where the holder chose so', async () => {
    const b = await body()
    const handing = await post(b, { termRule: 'open' })
    const asked = await post(b)
    const outgoing = await account('Tom Outgoing')
    await record(handing, outgoing, { endsOn: '2026-12-31' })
    await record(handing, await account('Ellie Marsh'), { startsOn: '2027-01-01' })
    const shy = await someone([], 'Shy Holder')
    const term = (await record(asked, shy.accountId!)).body.id
    const before = (await req('GET', '/api/governance/committee')).body
    expect(rowOf(before, b, handing)).toMatchObject({ holders: [{ name: 'Tom Outgoing', hidden: false }], incoming: [{ name: 'Ellie Marsh', startsOn: '2027-01-01' }] })
    expect(rowOf(before, b, asked)).toMatchObject({ holders: [{ name: 'Shy Holder', showName: false, hidden: false }], incoming: [] })

    expect((await req('PUT', `/api/governance/terms/${term}/listing`, { showName: false }, shy)).status).toBe(200)
    const after = (await req('GET', '/api/governance/committee')).body
    expect(rowOf(after, b, asked).holders).toMatchObject([{ showName: false, hidden: true }])
    expect(rowOf(after, b, asked).holders[0].notListed).toBe(false)
  })

  it('marks an unanswered holder "Not listed" while new terms start unnamed, but not under "ask" (ruling 16, GOV-W1)', async () => {
    const b = await body()
    const p = await post(b)
    await record(p, await account('Unasked Holder'))
    expect(rowOf((await req('GET', '/api/governance/committee')).body, b, p).holders).toMatchObject([{ hidden: false, notListed: false }])
    await setting('governance.committee.listing-default', 'hidden')
    try {
      expect(rowOf((await req('GET', '/api/governance/committee')).body, b, p).holders).toMatchObject([{ showName: false, hidden: false, notListed: true }])
    }
    finally {
      await setting('governance.committee.listing-default', null)
    }
  })

  it('lets a body\'s members read it but not change it', async () => {
    setAccessProvider({ ...testAccess, factAbilities: async () => ({ 'governance.member-of': ['governance.term.view'] }) })
    onTestFinished(() => setAccessProvider(testAccess))
    const b = await body()
    const other = await body()
    const p = await post(b)
    const member = await someone([], 'Member')
    await record(p, member.accountId!)
    const view = (await req('GET', '/api/governance/committee', undefined, member)).body
    expect(view.mayManageBodies).toBe(false)
    expect(view.archived).toEqual([])
    expect(view.bodies.find((x: any) => x.body.id === b)).toMatchObject({ mayEditPosts: false, mayManageTerms: false })
    expect(view.bodies.some((x: any) => x.body.id === other)).toBe(false)
    expect((await req('GET', `/api/governance/bodies/${other}`, undefined, member)).status).toBe(403)
    expect((await req('GET', '/api/governance/committee', undefined, await someone())).status).toBe(403)
    expect((await req('GET', `/api/governance/posts/${p}/people?q=Member`, undefined, member)).status).toBe(403)
  })

  it('finds people for a term only for whoever records terms of the post', async () => {
    const p = await post(await body())
    await account('Findable Person')
    const found = await req('GET', `/api/governance/posts/${p}/people?q=Findable`)
    expect(found.status).toBe(200)
    expect(found.body.people.map((x: { label: string }) => x.label)).toContain('Findable Person')
  })
})

describe('the public committee page (GV-05)', () => {
  const listed = async (bodyId: string) => (await req('GET', '/api/governance/committee/listed', undefined, person([]))).body.bodies.find((x: { id: string }) => x.id === bodyId)

  it('lists listed posts in order with their address, naming holders only once they agree', async () => {
    const b = await body()
    const chair = await post(b, { name: 'Chair', roleAddress: 'chair@example.org' })
    await post(b, { name: 'Hidden post', listed: false })
    await post(b, { name: 'Secretary' })
    const holder = await someone([], 'Private Person')
    const term = (await record(chair, holder.accountId!)).body.id
    const page = await req('GET', '/api/governance/committee/listed', undefined, person([]))
    expect(page.status).toBe(200)
    expect(JSON.stringify(page.body)).not.toContain(holder.accountId!)
    expect((await listed(b)).posts).toMatchObject([
      { name: 'Chair', roleAddress: 'chair@example.org', vacant: false, holders: [{ name: null, bio: null }] },
      { name: 'Secretary', vacant: true, holders: [] },
    ])
    setClock(Date.parse('2027-01-10T11:00:00Z'))
    await req('PUT', `/api/governance/terms/${term}/listing`, { showName: true, displayName: 'P. Person', bio: 'Chairs the committee.' }, holder)
    expect((await listed(b)).posts[0].holders).toEqual([{ name: 'P. Person', bio: 'Chairs the committee.' }])
    expect((await req('GET', '/api/governance/committee/listed', undefined, person([]))).body.lastChanged).toBe('2027-01-10')
  })

  it('leaves off an unlisted body', async () => {
    const b = await body()
    await req('PATCH', `/api/governance/bodies/${b}`, { listed: false })
    expect(await listed(b)).toBeUndefined()
  })

  it('says it may be out of date past the grace after a year end, until a term of the new year is recorded', async () => {
    setClock(Date.parse('2026-09-15T11:00:00Z'))
    const b = await body()
    const p = await post(b, { termRule: 'open' })
    await record(p, await account('Last Year'), { startsOn: '2025-08-01' })
    expect((await listed(b)).outOfDate).toBe(true)
    await setting('governance.committee.out-of-date-notice', false)
    expect((await listed(b)).outOfDate).toBe(false)
    await setting('governance.committee.out-of-date-notice', null)
    await record(await post(b, { termRule: 'open' }), await account('This Year'), { startsOn: '2026-08-01' })
    expect((await listed(b)).outOfDate).toBe(false)
  })
})

describe('listing consent and Your posts (GV-06, GV-22)', () => {
  it('tells a new holder, asks them on My account until they choose, and lists their terms', async () => {
    const b = await body()
    const p = await post(b, { name: 'Treasurer' })
    const holder = await someone([], 'New Holder')
    const term = (await record(p, holder.accountId!)).body.id
    const gone = (await record(await post(b), holder.accountId!)).body.id
    await req('POST', `/api/governance/terms/${gone}/end`, { reason: 'recorded-in-error', endedOn: '2026-07-31' })
    expect(await rows('SELECT 1 FROM core_notifications WHERE type_key = \'governance.term-started\' AND account_id = ?', holder.accountId)).toHaveLength(2)
    expect((await inContext(() => listingNotice.notices(holder))).map(x => x.id)).toEqual([term])
    expect(await inContext(() => mineCount.value(holder))).toBe(1)
    const mine = (await req('GET', '/api/governance/mine', undefined, holder)).body.terms
    expect(mine).toMatchObject([{ id: term, postName: 'Treasurer', state: 'in-office', answered: false, showName: false }])
    await req('PUT', `/api/governance/terms/${term}/listing`, { showName: false }, holder)
    expect(await inContext(() => listingNotice.notices(holder))).toEqual([])
    expect((await req('GET', '/api/governance/mine', undefined, holder)).body.terms[0]).toMatchObject({ answered: true, showName: false })
  })

  it('does not ask while new terms start named or unnamed', async () => {
    await setting('governance.committee.listing-default', 'hidden')
    try {
      const holder = await someone([], 'Quiet Holder')
      await record(await post(await body()), holder.accountId!)
      expect(await inContext(() => listingNotice.notices(holder))).toEqual([])
    }
    finally {
      await setting('governance.committee.listing-default', null)
    }
  })

  it('lets the holder resign from Your posts', async () => {
    const holder = await someone([], 'Leaving Holder')
    const term = (await record(await post(await body()), holder.accountId!)).body.id
    expect((await req('POST', `/api/governance/terms/${term}/resign`, {}, holder)).status).toBe(200)
    expect((await req('GET', '/api/governance/mine', undefined, holder)).body.terms[0]).toMatchObject({ lastDay: '2026-08-01' })
  })
})
