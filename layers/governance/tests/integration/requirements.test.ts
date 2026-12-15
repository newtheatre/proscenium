// GV-17 Office as a requirement (part 4): governance.member-of:<body> and governance.post-holder:<post>
// on core.requirement, met on the days a term is in office, so a duty, a competency or a post can require office.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, requirements, setClock } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { env, inContext, person, server, setModule } from '../../../../tests/integration/helpers'
import bodiesPost from '../../server/api/governance/bodies/index.post'
import bodyPatch from '../../server/api/governance/bodies/[id].patch'
import postsPost from '../../server/api/governance/bodies/[id]/posts.post'
import postGet from '../../server/api/governance/posts/[id].get'
import termsPost from '../../server/api/governance/posts/[id]/terms.post'
import endPost from '../../server/api/governance/terms/[id]/end.post'
import optionsGet from '../../server/api/governance/requirement-options.get'

const handle = server({
  'POST /api/governance/bodies': bodiesPost,
  'PATCH /api/governance/bodies/:id': bodyPatch,
  'POST /api/governance/bodies/:id/posts': postsPost,
  'GET /api/governance/posts/:id': postGet,
  'POST /api/governance/posts/:id/terms': termsPost,
  'POST /api/governance/terms/:id/end': endPost,
  'GET /api/governance/requirement-options': optionsGet,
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
  const r = await req('POST', `/api/governance/bodies/${bodyId}/posts`, { key: `post-${++n}`, name: `Post ${n}`, termRule: 'year_end', seats: 3, ...fields })
  expect(r.status, JSON.stringify(r.body)).toBe(200)
  return r.body.id
}
const record = (postId: string, accountId: string, fields: object = {}) =>
  req('POST', `/api/governance/posts/${postId}/terms`, { accountId, capacity: 'elected', startsOn: '2026-08-01', ...fields })
const check = (accounts: (string | null)[], refs: string[], at?: number) =>
  inContext(() => requirements.check({ accounts, refs, at, whenUnavailable: 'met' }))

beforeAll(async () => {
  setClock(AUG_1)
  await setModule('governance', true)
  await setting('core.locale.time-zone', 'Europe/London')
  await setting('core.organisation.year-end', '07-31')
  manager = person(MANAGE, { accountId: await account('Manager') })
})
beforeEach(() => {
  resetRateLimits()
  setClock(AUG_1)
})
afterAll(() => setClock(undefined))

describe('the two sources (GV-17)', () => {
  it('offers each body and each post, and labels them in words', async () => {
    const b = await body('Executive committee')
    const p = await post(b, { name: 'Treasurer' })
    const options = await inContext(async () => [...await requirements.options('governance.member-of', 'executive'), ...await requirements.options('governance.post-holder', 'treasurer')])
    expect(options).toEqual(expect.arrayContaining([
      expect.objectContaining({ reference: `governance.member-of:${b}`, label: 'Is on the Executive committee' }),
      expect.objectContaining({ reference: `governance.post-holder:${p}`, label: 'Holds the post Treasurer' }),
    ]))
    const labels = await inContext(() => requirements.describe([`governance.member-of:${b}`, `governance.post-holder:${p}`, 'governance.post-holder:gpo_gone']))
    expect(labels[`governance.member-of:${b}`]!.label).toBe('Is on the Executive committee')
    expect(labels['governance.post-holder:gpo_gone']!.label).toBe('A post no longer kept')
  })

  it('leaves an archived body out of the picker but still names it', async () => {
    const b = await body('Old board')
    await req('PATCH', `/api/governance/bodies/${b}`, { archived: true })
    const options = await inContext(() => requirements.options('governance.member-of', 'old board'))
    expect(options.map(o => o.reference)).not.toContain(`governance.member-of:${b}`)
    expect((await inContext(() => requirements.describe([`governance.member-of:${b}`])))[`governance.member-of:${b}`]!.label).toBe('Is on the Old board')
  })

  it('is met from the first to the last day of a term, London time, and not after', async () => {
    const b = await body('Committee')
    const p = await post(b, { name: 'Secretary', termRule: 'open' })
    const holder = await account('Holder')
    const outsider = await account('Outsider')
    const term = (await record(p, holder, { startsOn: '2026-08-03' })).body.id
    const refs = [`governance.member-of:${b}`, `governance.post-holder:${p}`]

    const before = await check([holder], refs)
    expect(before.every(a => a.verdict === 'not-met')).toBe(true)
    expect(before.find(a => a.ref === refs[0])!.reason).toBe('This is for the Committee.')
    expect(before.find(a => a.ref === refs[1])!.reason).toBe('This is for the Secretary.')

    const during = await check([holder, outsider], refs, AUG_1 + 2 * DAY)
    expect(during.filter(a => a.account === holder).map(a => a.verdict)).toEqual(['met', 'met'])
    expect(during.filter(a => a.account === outsider).map(a => a.verdict)).toEqual(['not-met', 'not-met'])

    setClock(AUG_1 + 3 * DAY)
    expect((await req('POST', `/api/governance/terms/${term}/end`, { endedOn: '2026-08-05', reason: 'resigned' })).status).toBe(200)
    // 23:30 on 5 August in London is 22:30 UTC, still the last day; 00:30 on the 6th is not.
    expect((await check([holder], refs, Date.parse('2026-08-05T22:30:00Z'))).map(a => a.verdict)).toEqual(['met', 'met'])
    expect((await check([holder], refs, Date.parse('2026-08-05T23:30:00Z'))).map(a => a.verdict)).toEqual(['not-met', 'not-met'])
  })

  it('asks someone signed out to sign in', async () => {
    const b = await body('Board')
    const [answer] = await check([null], [`governance.member-of:${b}`])
    expect(answer!.verdict).toBe('not-met')
    expect(answer!.reason).toBe('This is for the Board. Sign in if you are on it.')
  })

  it('answers unavailable for a body or post no longer kept, so the host decides', async () => {
    const [answer] = await check([await account('Anyone')], ['governance.post-holder:gpo_gone'])
    expect(answer).toMatchObject({ verdict: 'met', unavailable: true })
  })
})

describe('posts that require office (GV-17, T2)', () => {
  it('refuses a term to someone not on the body the post requires, with the source\'s reason', async () => {
    const trustees = await body('Trustees')
    const trustee = await post(trustees, { name: 'Trustee' })
    const committee = await body()
    const liaison = await post(committee, { name: 'Trustee liaison', requirements: [`governance.member-of:${trustees}`] })
    const member = await account('Trustee')
    const other = await account('Not a trustee')
    await record(trustee, member)

    const refused = await record(liaison, other)
    expect(refused.body.code).toBe('governance.term.requirement')
    expect(refused.body.reason).toContain('This is for the Trustees.')
    expect((await record(liaison, member)).status).toBe(200)
  })

  it('offers office alongside other modules\' requirements and names them on the post page', async () => {
    const b = await body('Panel')
    const p = await post(b, { name: 'Chair of the panel' })
    const offered = (await req('GET', '/api/governance/requirement-options')).body.options as { value: string, label: string }[]
    expect(offered).toEqual(expect.arrayContaining([{ value: `governance.post-holder:${p}`, label: 'Holds the post Chair of the panel' }]))
    expect(offered.some(o => o.value.startsWith('core.access-scheme'))).toBe(false)

    const needs = await post(b, { name: 'Vice chair', requirements: [`governance.post-holder:${p}`] })
    const page = (await req('GET', `/api/governance/posts/${needs}`)).body
    expect(page.requirements).toEqual([{ ref: `governance.post-holder:${p}`, label: 'Holds the post Chair of the panel' }])
  })
})
