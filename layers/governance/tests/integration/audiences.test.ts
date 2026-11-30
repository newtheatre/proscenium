// GV-19 Committee audiences: Communications can address a body's or a post's holders in office today.
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { env, inContext, person, server, setModule } from '../../../../tests/integration/helpers'
import { audienceSource, checkParams } from '../../../communications/server/services'
import bodiesPost from '../../server/api/governance/bodies/index.post'
import postsPost from '../../server/api/governance/bodies/[id]/posts.post'
import termsPost from '../../server/api/governance/posts/[id]/terms.post'

const handle = server({
  'POST /api/governance/bodies': bodiesPost,
  'POST /api/governance/bodies/:id/posts': postsPost,
  'POST /api/governance/posts/:id/terms': termsPost,
})
const AUG_1 = Date.parse('2026-08-01T11:00:00Z')
let manager: ReturnType<typeof person>

async function account(name: string): Promise<string> {
  const id = newId('acc')
  await env.DB.prepare('INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, ?, \'staff\', ?)').bind(id, name, AUG_1).run()
  return id
}
async function req(path: string, body: object): Promise<string> {
  const r = await handle(new Request(`https://test${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'host': 'test', 'x-test-actor': JSON.stringify(manager), 'idempotency-key': newId('idem') },
    body: JSON.stringify(body),
  }))
  const answer = await r.json() as { id: string }
  expect(r.status, JSON.stringify(answer)).toBe(200)
  return answer.id
}
async function setting(key: string, value: unknown): Promise<void> {
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), key, value, { reason: 'test', confirm: true })
    await unit.commit()
  })
}
async function chosen(key: string, params: Record<string, string>): Promise<{ count: number, ids: string[], includes: boolean[] }> {
  return inContext(async () => {
    const source = await audienceSource(key)
    const checked = checkParams(source, params)
    const page = await source.page(checked, null)
    const ids = page.subjects.map(s => 'accountId' in s ? s.accountId : s.email).sort()
    return { count: await source.count(checked), ids, includes: await Promise.all(ids.map(id => source.includes!(checked, id))) }
  })
}

let body: string, treasurer: string, chair: string, ada: string, ben: string, cal: string

beforeAll(async () => {
  setClock(AUG_1)
  resetRateLimits()
  await setModule('governance', true)
  await setModule('communications', true)
  await setting('core.locale.time-zone', 'Europe/London')
  await setting('core.organisation.year-end', '07-31')
  manager = person(['governance.body.manage', 'governance.post.manage', 'governance.term.view', 'governance.term.manage'], { accountId: await account('Manager') })
  ;[ada, ben, cal] = [await account('Ada'), await account('Ben'), await account('Cal')]
  body = await req('/api/governance/bodies', { name: 'Executive committee' })
  treasurer = await req(`/api/governance/bodies/${body}/posts`, { key: 'treasurer', name: 'Treasurer', termRule: 'year_end', seats: 1 })
  chair = await req(`/api/governance/bodies/${body}/posts`, { key: 'chair', name: 'Chair', termRule: 'year_end', seats: 1 })
  await req(`/api/governance/posts/${treasurer}/terms`, { accountId: ada, capacity: 'elected', startsOn: '2026-08-01' })
  await req(`/api/governance/posts/${chair}/terms`, { accountId: ben, capacity: 'elected', startsOn: '2026-08-01' })
  await req(`/api/governance/posts/${chair}/terms`, { accountId: cal, capacity: 'elected', startsOn: '2026-07-01', endsOn: '2026-07-31' })
})

describe('committee audiences (GV-19)', () => {
  it('chooses everyone in office on a body today, and nobody whose term has ended', async () => {
    expect(await chosen('governance.body-members', { body })).toEqual({ count: 2, ids: [ada, ben].sort(), includes: [true, true] })
  })

  it('chooses the holders of one post', async () => {
    expect(await chosen('governance.post-holders', { post: treasurer })).toEqual({ count: 1, ids: [ada], includes: [true] })
  })

  it('says whether one account is chosen without paging', async () => {
    const source = await inContext(() => audienceSource('governance.body-members'))
    expect(await inContext(() => source.includes!({ body }, cal))).toBe(false)
  })
})
