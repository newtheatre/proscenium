// PP-23 (screen 11): which spaces the board shows and in what order, each one's changeover read as at
// least core's turnaround, and the tech features it offers from the theatre's list of tech needs.
import { describe, expect, it } from 'vitest'
import { newId } from '#kit'
import type { Actor } from '#kit'
import { call, inContext, rows, server } from '../../../../tests/integration/helpers'
import spacesGet from '../../server/api/programme-planning/spaces/index.get'
import spacePatch from '../../server/api/programme-planning/spaces/[space].patch'
import orderPut from '../../server/api/programme-planning/spaces/order.put'
import { TECH_NEED } from '../../shared/plans'
import { looker, programmer, req, season, started, venue } from './stage'

const app = server({
  'GET /api/programme-planning/spaces': spacesGet,
  'PATCH /api/programme-planning/spaces/:space': spacePatch,
  'PUT /api/programme-planning/spaces/order': orderPut,
})

async function ask<T = any>(actor: Actor, method: string, path: string, body?: unknown): Promise<{ status: number, body: T }> {
  const response = await call(app, method, path, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}

async function need(slug: string): Promise<string> {
  const { ensureVocabularies } = await import('../../../core/server/vocabularies/service')
  await inContext(() => ensureVocabularies('programme-planning'))
  return (await rows<{ id: string }>('SELECT id FROM core_terms WHERE vocabulary_key = ? AND slug = ?', TECH_NEED, slug))[0]!.id
}

describe('planning spaces (PP-23)', () => {
  it('sets a space\'s changeover and features, and refuses a term from another list', async () => {
    const hall = await venue('Set-up hall')
    const [piano, blackout] = [await need('piano'), await need('blackout')]
    expect((await ask(looker, 'PATCH', `/api/programme-planning/spaces/${hall.spaceId}`, { changeoverMinutes: 10 })).status).toBe(403)

    const saved = await ask(programmer, 'PATCH', `/api/programme-planning/spaces/${hall.spaceId}`, { changeoverMinutes: 10, featureIds: [piano, blackout] })
    expect(saved.status, JSON.stringify(saved.body)).toBe(200)
    const listed = await ask(programmer, 'GET', '/api/programme-planning/spaces')
    expect(listed.body).toEqual(expect.objectContaining({ changeoverMinutes: 30, turnaroundMinutes: expect.any(Number) }))
    expect(listed.body.needs.map((n: { label: string }) => n.label)).toEqual(expect.arrayContaining(['Piano', 'Blackout', 'Sprung floor']))
    const mine = listed.body.spaces.find((s: { id: string }) => s.id === hall.spaceId)
    expect(mine).toEqual(expect.objectContaining({ onBoard: true, changeoverMinutes: 10 }))
    expect([...mine.featureIds].sort()).toEqual([piano, blackout].sort())

    const other = (await rows<{ id: string }>('SELECT id FROM core_terms WHERE vocabulary_key <> ? AND retired_at IS NULL LIMIT 1', TECH_NEED))[0]!.id
    const refused = await ask(programmer, 'PATCH', `/api/programme-planning/spaces/${hall.spaceId}`, { featureIds: [piano, other] })
    expect(refused.body.code).toBe('programme-planning.space.feature')
    expect(await rows('SELECT term_id FROM programme_planning_space_features WHERE space_id = ? ORDER BY term_id', hall.spaceId)).toEqual([piano, blackout].sort().map(term_id => ({ term_id })))
  })

  it('takes a space off the board and puts the rest in the order chosen', async () => {
    const [first, second, third] = [await venue('Order A'), await venue('Order B'), await venue('Order C')]
    const planId = await started((await season()).slug)
    expect((await ask(programmer, 'PUT', '/api/programme-planning/spaces/order', { spaceIds: [third.spaceId, first.spaceId, second.spaceId] })).status).toBe(200)
    expect((await ask(programmer, 'PATCH', `/api/programme-planning/spaces/${first.spaceId}`, { onBoard: false })).status).toBe(200)

    const board = await req(programmer, 'GET', `/api/programme-planning/plans/${planId}/board?day=2027-01-19`)
    const shown = board.body.spaces.map((s: { id: string }) => s.id).filter((id: string) => [first, second, third].some(v => v.spaceId === id))
    expect(shown).toEqual([third.spaceId, second.spaceId])
    const listed = await ask(programmer, 'GET', '/api/programme-planning/spaces')
    expect(listed.body.spaces.find((s: { id: string }) => s.id === first.spaceId).onBoard).toBe(false)

    const unknown = await ask(programmer, 'PUT', '/api/programme-planning/spaces/order', { spaceIds: [second.spaceId, 'spc_nothing'] })
    expect(unknown.body.code).toBe('programme-planning.space.unknown')
  })
})
