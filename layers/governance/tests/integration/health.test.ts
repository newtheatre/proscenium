// GV-20 Health checks, home cards and figures: an out-of-date committee, empty seats, lapsed documents
// and holders who no longer meet a requirement on health; cards for handovers, documents due and new
// feedback; and the four level figures on core.measure, answered for today only.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import type { Actor, MeasureQuery } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { env, inContext, person, server, setModule } from '../../../../tests/integration/helpers'
import { members } from '../../../../tests/fixtures/modules/seats/server/contributions/core.requirement/seats'
import bodiesPost from '../../server/api/governance/bodies/index.post'
import postsPost from '../../server/api/governance/bodies/[id]/posts.post'
import termsPost from '../../server/api/governance/posts/[id]/terms.post'
import endPost from '../../server/api/governance/terms/[id]/end.post'
import outOfDate from '../../server/contributions/core.health-check/committee-out-of-date'
import vacantHealth from '../../server/contributions/core.health-check/posts-vacant'
import lapsedHealth from '../../server/contributions/core.health-check/documents-lapsed'
import unmetHealth from '../../server/contributions/core.health-check/holders-unmet'
import bodiesStep from '../../server/contributions/core.setup-step/bodies'
import handoverCount from '../../server/contributions/core.count/my-handover'
import documentsCount from '../../server/contributions/core.count/documents-due'
import feedbackCount from '../../server/contributions/core.count/feedback-waiting'
import overdueMeasure from '../../server/contributions/core.measure/documents-overdue'
import lapsedMeasure from '../../server/contributions/core.measure/documents-lapsed'
import feedbackMeasure from '../../server/contributions/core.measure/feedback-open'
import vacantMeasure from '../../server/contributions/core.measure/posts-vacant'

const handle = server({
  'POST /api/governance/bodies': bodiesPost,
  'POST /api/governance/bodies/:id/posts': postsPost,
  'POST /api/governance/posts/:id/terms': termsPost,
  'POST /api/governance/terms/:id/end': endPost,
})
const MANAGE = ['governance.body.manage', 'governance.post.manage', 'governance.term.view', 'governance.term.manage']
const AUG_1 = Date.parse('2026-08-01T11:00:00Z')
const DAY = 86_400_000
let manager: ReturnType<typeof person>

async function account(name: string): Promise<string> {
  const id = newId('acc')
  await env.DB.prepare('INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, ?, \'staff\', ?)').bind(id, name, AUG_1).run()
  return id
}
async function req<T = any>(method: string, path: string, body?: object): Promise<{ status: number, body: T }> {
  const r = await handle(new Request(`https://test${path}`, {
    method,
    headers: { 'content-type': 'application/json', 'host': 'test', 'x-test-actor': JSON.stringify(manager), 'idempotency-key': newId('idem') },
    body: body === undefined ? undefined : JSON.stringify(body),
  }))
  return { status: r.status, body: await r.json() as T }
}
const setting = (key: string, value: unknown) => inContext(async () => {
  const unit = createUnit()
  await changeSetting(unit.view(), key, value, { reason: 'test', confirm: true })
  await unit.commit()
})

let n = 0
async function body(name = `Committee ${++n}`): Promise<string> {
  return (await req('POST', '/api/governance/bodies', { name })).body.id
}
async function post(bodyId: string, fields: object = {}): Promise<string> {
  const r = await req('POST', `/api/governance/bodies/${bodyId}/posts`, { key: `post-${++n}`, name: `Post ${n}`, termRule: 'open', ...fields })
  expect(r.status, JSON.stringify(r.body)).toBe(200)
  return r.body.id
}
async function record(postId: string, accountId: string, startsOn = '2026-08-01'): Promise<string> {
  const r = await req('POST', `/api/governance/posts/${postId}/terms`, { accountId, capacity: 'elected', startsOn })
  expect(r.status, JSON.stringify(r.body)).toBe(200)
  return r.body.id
}
async function documentRow(fields: { kind?: string, nextReviewOn: string | null, ownerAccountId?: string, ownerPostId?: string, retired?: boolean }): Promise<string> {
  const id = newId('gvd')
  await env.DB.prepare(`INSERT INTO governance_documents (id, kind, title, owner_post_id, owner_account_id, next_review_on, retired_at, created_at, updated_at)
    VALUES (?, ?, 'A policy', ?, ?, ?, ?, ?, ?)`).bind(id, fields.kind ?? 'governance.policy', fields.ownerPostId ?? null, fields.ownerAccountId ?? null,
    fields.nextReviewOn, fields.retired ? AUG_1 : null, AUG_1, AUG_1).run()
  return id
}
async function feedbackRow(state: 'new' | 'acknowledged' | 'done'): Promise<void> {
  await env.DB.prepare(`INSERT INTO governance_feedback (id, reporter_id, kind, body, page_path, shell, state, handled_at, created_at, updated_at)
    VALUES (?, ?, 'bug', 'It broke', '/console', 'console', ?, ?, ?, ?)`).bind(newId('gfb'), await account('Reporter'), state, state === 'new' ? null : AUG_1, AUG_1, AUG_1).run()
}

/** How many a health sentence counts: "One post ..." or "3 posts ...", nought when all is well. */
async function counted(check: { check: () => Promise<{ state: string, sentence: string }> }, actor?: Actor): Promise<number> {
  const r = await inContext(() => check.check(), actor)
  return r.state === 'ok' ? 0 : r.sentence.startsWith('One') ? 1 : Number.parseInt(r.sentence)
}
const today = (by: MeasureQuery['by'] = []): MeasureQuery => ({ from: '2026-08-01', to: '2026-08-01', by })
async function level(measure: { read?: (q: MeasureQuery) => Promise<unknown> }, query: MeasureQuery = today()): Promise<number> {
  const r = await inContext(() => measure.read!(query)) as { rows: { value: number }[] }
  return r.rows.reduce((sum, row) => sum + row.value, 0)
}
const countFor = (count: { value: (actor: any) => Promise<number> }, accountId: string, abilities: string[] = []) => inContext(() => count.value(person(abilities, { accountId })))

beforeAll(async () => {
  setClock(AUG_1)
  await setModule('governance', true)
  await setting('core.locale.time-zone', 'Europe/London')
  await setting('core.organisation.year-end', '07-31')
  manager = person([...MANAGE, 'governance.feedback.triage', 'governance.document.manage'], { accountId: await account('Manager') })
})
beforeEach(() => {
  resetRateLimits()
  setClock(AUG_1)
})
afterAll(() => setClock(undefined))

describe('health (GV-20)', () => {
  it('counts posts with an empty seat until every seat is filled, and the figure agrees', async () => {
    const before = await counted(vacantHealth)
    const p = await post(await body(), { seats: 2 })
    await record(p, await account('First'))
    expect(await counted(vacantHealth)).toBe(before + 1)
    expect(await level(vacantMeasure)).toBe(before + 1)
    await record(p, await account('Second'))
    expect(await counted(vacantHealth)).toBe(before)
  })

  it('counts lapsed documents, never a retired or a draft one', async () => {
    const before = await counted(lapsedHealth)
    await documentRow({ nextReviewOn: '2026-07-15', ownerAccountId: await account('Owner') })
    await documentRow({ nextReviewOn: '2026-07-15', ownerAccountId: await account('Owner'), retired: true })
    await documentRow({ nextReviewOn: null, ownerAccountId: await account('Owner') })
    expect(await counted(lapsedHealth)).toBe(before + 1)
  })

  it('names a listed body with no term of the new committee year once the grace has passed', async () => {
    const b = await body('Trustees of the bar')
    await record(await post(b), await account('Old trustee'), '2025-08-01')
    expect((await inContext(() => outOfDate.check())).sentence).not.toContain('Trustees of the bar')
    setClock(Date.parse('2026-09-15T11:00:00Z'))
    const r = await inContext(() => outOfDate.check())
    expect(r.state).toBe('warning')
    expect(r.sentence).toContain('Trustees of the bar')
    expect(r.to).toBe('/console/governance')
  })

  it('lists a holder who no longer meets a requirement of their post', async () => {
    const trustees = await body('Board')
    const seat = await post(trustees)
    const liaison = await post(await body(), { requirements: [`governance.member-of:${trustees}`] })
    const holder = await account('Liaison')
    const trusteeTerm = await record(seat, holder)
    await record(liaison, holder)
    const before = await counted(unmetHealth)

    setClock(AUG_1 + DAY)
    expect((await req('POST', `/api/governance/terms/${trusteeTerm}/end`, { endedOn: '2026-08-02', reason: 'resigned' })).status).toBe(200)
    expect(await counted(unmetHealth)).toBe(before)
    setClock(AUG_1 + 2 * DAY)
    expect(await counted(unmetHealth)).toBe(before + 1)
  })

  it('counts a holder only when the person looking may ask about them', async () => {
    const seat = await post(await body(), { seats: 2 })
    const member = await account('Member')
    members.add(member)
    await record(seat, member)
    await record(seat, await account('Lapsed'))
    const looker = person(['seats.members.look-up'])
    const other = person(['governance.term.view'])
    const [lookerBefore, otherBefore] = [await counted(unmetHealth, looker), await counted(unmetHealth, other)]
    await env.DB.prepare('UPDATE governance_posts SET requirements = ? WHERE id = ?').bind(JSON.stringify(['seats:member']), seat).run()
    expect(await counted(unmetHealth, looker)).toBe(lookerBefore + 1)
    expect(await counted(unmetHealth, other)).toBe(otherBefore)
  })
})

describe('setup step', () => {
  it('"Who runs your theatre" is done once a body that is not archived has a post', async () => {
    const posts = await env.DB.prepare('SELECT id FROM governance_posts WHERE archived_at IS NULL').all<{ id: string }>()
    await env.DB.prepare('UPDATE governance_posts SET archived_at = ? WHERE archived_at IS NULL').bind(AUG_1).run()
    try {
      const empty = await body()
      expect(await inContext(() => bodiesStep.done())).toBe(false)
      await post(empty)
      expect(await inContext(() => bodiesStep.done())).toBe(true)
    }
    finally {
      for (const p of posts.results) await env.DB.prepare('UPDATE governance_posts SET archived_at = NULL WHERE id = ?').bind(p.id).run()
    }
  })
})

describe('home cards (GV-20)', () => {
  it('counts documents due or lapsed for their owner, named or by post', async () => {
    const named = await account('Named owner')
    const holder = await account('Post holder')
    const p = await post(await body())
    await record(p, holder)
    await documentRow({ nextReviewOn: '2026-07-20', ownerAccountId: named })
    await documentRow({ nextReviewOn: '2026-08-10', ownerAccountId: named })
    await documentRow({ nextReviewOn: '2027-08-10', ownerAccountId: named })
    await documentRow({ nextReviewOn: '2026-08-20', ownerPostId: p })
    expect(await countFor(documentsCount, named)).toBe(2)
    expect(await countFor(documentsCount, holder)).toBe(1)
    expect(await countFor(documentsCount, await account('Nobody'))).toBe(0)
  })

  it('counts new feedback for a triager only', async () => {
    const triager = ['governance.feedback.triage']
    const before = await countFor(feedbackCount, manager.accountId!, triager)
    await feedbackRow('new')
    await feedbackRow('done')
    expect(await countFor(feedbackCount, manager.accountId!, triager)).toBe(before + 1)
    expect(await countFor(feedbackCount, manager.accountId!)).toBe(0)
  })

  it('counts an open pack for its outgoing holder and a ready one for the incoming', async () => {
    const p = await post(await body())
    const outgoing = await account('Outgoing')
    const incoming = await account('Incoming')
    const at = AUG_1
    await env.DB.prepare('INSERT INTO governance_handover_packs (id, post_id, year_from, outgoing_account_id, state, created_at, updated_at) VALUES (?, ?, \'2027-08-01\', ?, \'open\', ?, ?)')
      .bind(newId('ghp'), p, outgoing, at, at).run()
    expect(await countFor(handoverCount, outgoing)).toBe(1)
    const q = await post(await body())
    await record(q, incoming, '2026-08-01')
    await env.DB.prepare('INSERT INTO governance_handover_packs (id, post_id, year_from, state, ready_at, created_at, updated_at) VALUES (?, ?, \'2026-08-01\', \'ready\', ?, ?, ?)')
      .bind(newId('ghp'), q, at, at, at).run()
    expect(await countFor(handoverCount, incoming)).toBe(1)
    expect(await countFor(handoverCount, await account('Bystander'))).toBe(0)
  })
})

describe('figures (GV-20)', () => {
  it('answers documents due and lapsed by kind, and open feedback', async () => {
    const owner = await account('Figures owner')
    const overdue = await level(overdueMeasure)
    const lapsed = await inContext(() => lapsedMeasure.read!(today(['governance.document-kind']))) as { rows: { keys: Record<string, string>, value: number }[] }
    const minutes = lapsed.rows.find(r => r.keys['governance.document-kind'] === 'governance.minutes')?.value ?? 0
    const open = await level(feedbackMeasure)
    await documentRow({ nextReviewOn: '2026-08-12', ownerAccountId: owner })
    await documentRow({ kind: 'governance.minutes', nextReviewOn: '2026-07-01', ownerAccountId: owner })
    await feedbackRow('acknowledged')
    expect(await level(overdueMeasure)).toBe(overdue + 1)
    const after = await inContext(() => lapsedMeasure.read!(today(['governance.document-kind']))) as { rows: { keys: Record<string, string>, value: number }[] }
    expect(after.rows.find(r => r.keys['governance.document-kind'] === 'governance.minutes')!.value).toBe(minutes + 1)
    expect(await level(feedbackMeasure)).toBe(open + 1)
  })

  it('answers only for a period that reaches today, since past levels are not kept', async () => {
    const past = await inContext(() => vacantMeasure.read!({ from: '2026-06-01', to: '2026-06-30', by: [] }))
    expect(past).toBe('unsupported')
    const scoped = await inContext(() => vacantMeasure.read!({ ...today(), scope: { production: 'prd_x' } }))
    expect(scoped).toBe('unsupported')
    expect(await level(vacantMeasure, { from: '2026-08-01', to: '2027-07-31', by: [] })).toBe(await level(vacantMeasure))
  })
})
