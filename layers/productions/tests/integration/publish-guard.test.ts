// Part 8, the publish guard (PD-23): warn publishes and leaves a needed "Rights not secured" line,
// refuse stops core's publish naming the licence, and a visiting production is never stopped.
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import createProduction from '../../../core/server/api/core/productions/index.post'
import patchProduction from '../../../core/server/api/core/productions/[id]/index.patch'
import publish from '../../../core/server/api/core/productions/[id]/publish.post'
import recordChecks from '../../../core/server/api/core/record-checks.get'
import { inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import licencesPost from '../../server/api/productions/[id]/licences/index.post'
import movePost from '../../server/api/productions/[id]/licences/[licence]/move.post'

const handle = server({
  'POST /api/core/productions': createProduction,
  'PATCH /api/core/productions/:id': patchProduction,
  'POST /api/core/productions/:id/publish': publish,
  'GET /api/core/record-checks': recordChecks,
  'POST /api/productions/:id/licences': licencesPost,
  'POST /api/productions/:id/licences/:licence/move': movePost,
})
const producer = person(['core.production.create', 'core.production.edit', 'core.production.publish', 'core.production.view', 'productions.licence.manage', 'productions.licence.view'])

async function req<T = any>(method: string, path: string, body?: object): Promise<{ status: number, body: T }> {
  const r = await handle(new Request(`https://test${path}`, {
    method,
    headers: { 'content-type': 'application/json', 'host': 'test', 'x-test-actor': JSON.stringify(producer), 'idempotency-key': newId('idem') },
    body: body === undefined ? undefined : JSON.stringify(body),
  }))
  return { status: r.status, body: await r.json() as T }
}
const setMode = (mode: 'warn' | 'refuse') => inContext(async () => {
  const unit = createUnit()
  await changeSetting(unit.view(), 'productions.rights.publish-without-licence', mode, { reason: 'test', confirm: true })
  await unit.commit()
})
let n = 0
async function ready(kind: 'own' | 'visiting'): Promise<string> {
  const id = (await req('POST', '/api/core/productions', { title: `Guarded ${++n}`, kind })).body.id as string
  await inContext(async () => (await import('../../../core/server/vocabularies/service')).ensureVocabularies())
  const category = (await rows<{ id: string }>("SELECT id FROM core_terms WHERE vocabulary_key = 'core.production-category' AND slug = 'play'"))[0]!.id
  await req('PATCH', `/api/core/productions/${id}`, { summary: 'A play.', categoryTermId: category, effectsConfirmedNone: true, advisoriesConfirmedNone: true, externalBookingUrl: 'https://tickets.example/book' })
  return id
}
const applied = async (productionId: string) => {
  const made = await req('POST', `/api/productions/${productionId}/licences`, { workTitle: 'The Seagull' })
  await req('POST', `/api/productions/${productionId}/licences/${made.body.id}/move`, { to: 'apply', on: '2026-11-01' })
}
const rightsLine = async (id: string) => (await req('GET', `/api/core/record-checks?record=core.production&id=${id}`)).body.checks.find((c: { id: string }) => c.id === 'productions.rights-secured')

beforeAll(() => setModule('productions', true))
beforeEach(() => resetRateLimits())
afterEach(() => setMode('warn'))

describe('the publish guard (PD-23)', () => {
  it('warns: an own production with an applied licence publishes, leaving a needed line', async () => {
    const id = await ready('own')
    await applied(id)
    expect((await req('POST', `/api/core/productions/${id}/publish`, {})).status).toBe(200)
    expect(await rightsLine(id)).toMatchObject({ done: false, sentence: 'Rights not secured', needed: true })
  })

  it('refuses: the same production is not published, and the refusal names the licence', async () => {
    await setMode('refuse')
    const id = await ready('own')
    await applied(id)
    const refused = await req('POST', `/api/core/productions/${id}/publish`, {})
    expect(refused.status).toBe(409)
    expect(refused.body).toMatchObject({ code: 'productions.rights.not-secured' })
    expect(refused.body.reason).toContain('The Seagull')
    expect((await rows<{ state: string }>('SELECT state FROM core_productions WHERE id = ?', id))[0]!.state).toBe('draft')
  })

  it('never stops a visiting production, even with no licence', async () => {
    await setMode('refuse')
    const id = await ready('visiting')
    expect((await req('POST', `/api/core/productions/${id}/publish`, {})).status).toBe(200)
    expect(await rightsLine(id)).toBeUndefined()
  })
})
