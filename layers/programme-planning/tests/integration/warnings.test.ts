// PP-13 to PP-16: the board warns of a changeover too short, a time outside the entry's windows, a
// tech need the space lacks and a length off the running time; a soft warning is acknowledged with a
// note until its facts change, and a hard one cannot be.
import { describe, expect, it } from 'vitest'
import { newId } from '#kit'
import type { Actor } from '#kit'
import { call, inContext, rows, server } from '../../../../tests/integration/helpers'
import placementsPost from '../../server/api/programme-planning/plans/[id]/placements.post'
import placementPatch from '../../server/api/programme-planning/plans/[id]/placements/[performance].patch'
import decisionPost from '../../server/api/programme-planning/plans/[id]/entries/[entry]/[decision].post'
import ackPost from '../../server/api/programme-planning/plans/[id]/acknowledgements.post'
import publishGet from '../../server/api/programme-planning/plans/[id]/publish.get'
import entryPatch from '../../server/api/programme-planning/entries/[entry]/index.patch'
import windowsPut from '../../server/api/programme-planning/entries/[entry]/windows.put'
import needsPut from '../../server/api/programme-planning/entries/[entry]/needs.put'
import spacePatch from '../../server/api/programme-planning/spaces/[space].patch'
import { TECH_NEED } from '../../shared/plans'
import { programmer, req, season, started, venue } from './stage'

const app = server({
  'POST /api/programme-planning/plans/:id/placements': placementsPost,
  'PATCH /api/programme-planning/plans/:id/placements/:performance': placementPatch,
  'POST /api/programme-planning/plans/:id/entries/:entry/:decision': decisionPost,
  'POST /api/programme-planning/plans/:id/acknowledgements': ackPost,
  'GET /api/programme-planning/plans/:id/publish': publishGet,
  'PATCH /api/programme-planning/entries/:entry': entryPatch,
  'PUT /api/programme-planning/entries/:entry/windows': windowsPut,
  'PUT /api/programme-planning/entries/:entry/needs': needsPut,
  'PATCH /api/programme-planning/spaces/:space': spacePatch,
})

const HOUR = 3_600_000
const MINUTE = 60_000
// 26 January 2027 is in winter, so London is on UTC.
const JAN_26 = Date.UTC(2027, 0, 26)

async function ask<T = any>(actor: Actor, method: string, path: string, body?: unknown): Promise<{ status: number, body: T }> {
  const response = await call(app, method, path, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}
const version = async (planId: string) => (await rows<{ version: number }>('SELECT version FROM programme_planning_plans WHERE id = ?', planId))[0]!.version
async function need(slug: string): Promise<string> {
  const { ensureVocabularies } = await import('../../../core/server/vocabularies/service')
  await inContext(() => ensureVocabularies('programme-planning'))
  return (await rows<{ id: string }>('SELECT id FROM core_terms WHERE vocabulary_key = ? AND slug = ?', TECH_NEED, slug))[0]!.id
}

async function stage(name: string) {
  const planId = await started((await season()).slug)
  const base = `/api/programme-planning/plans/${planId}`
  const hall = await venue(name)
  const accepted = async (title: string, minutes: number) => {
    const entryId = (await req(programmer, 'POST', `${base}/entries`, { title, kind: 'own', minutes })).body.entryId as string
    expect((await ask(programmer, 'POST', `${base}/entries/${entryId}/accept`, { version: await version(planId) })).status).toBe(200)
    return entryId
  }
  const place = async (entryId: string, startsAt: number) => {
    const res = await ask(programmer, 'POST', `${base}/placements`, { entryId, spaceId: hall.spaceId, startsAt, version: await version(planId) })
    expect(res.status, JSON.stringify(res.body)).toBe(200)
    return res.body.performanceId as string
  }
  const warnings = async (performanceId: string) => {
    const board = await req(programmer, 'GET', `${base}/board?day=2027-01-26`)
    const items = board.body.occupancy.find((o: { spaceId: string }) => o.spaceId === hall.spaceId).items
    return items.find((i: { record: { id: string } }) => i.record.id === performanceId).placement as { warnings: { kind: string, key: string, hard: boolean, note: boolean, acknowledged: { note: string | null } | null }[], preferMet: boolean }
  }
  return { planId, base, hall, accepted, place, warnings }
}

describe('soft warnings (PP-13 to PP-16)', () => {
  it('warns of a short changeover from the space\'s own, acknowledges it with a note, and lets it lapse when the show moves', async () => {
    const s = await stage('Warning hall')
    expect((await ask(programmer, 'PATCH', `/api/programme-planning/spaces/${s.hall.spaceId}`, { changeoverMinutes: 60 })).status).toBe(200)
    const [first, second] = [await s.accepted('Early Show', 120), await s.accepted('Late Show', 60)]
    const one = await s.place(first, JAN_26 + 18 * HOUR)
    const two = await s.place(second, JAN_26 + 20 * HOUR + 30 * MINUTE)
    const before = await s.warnings(one)
    expect(before.warnings.map(w => [w.kind, w.hard, w.acknowledged])).toEqual([['changeover', false, null]])

    const key = before.warnings[0]!.key
    const acked = await ask(programmer, 'POST', `${s.base}/acknowledgements`, { key, note: 'Both companies agreed a quick turn' })
    expect(acked.status, JSON.stringify(acked.body)).toBe(200)
    expect((await s.warnings(one)).warnings[0]!.acknowledged).toEqual({ note: 'Both companies agreed a quick turn' })
    const review = await ask(programmer, 'GET', `${s.base}/publish`)
    expect(review.body.drafts.find((d: { performanceId: string }) => d.performanceId === one).warnings[0].acknowledged).toEqual({ note: 'Both companies agreed a quick turn' })

    expect((await ask(programmer, 'POST', `${s.base}/acknowledgements`, { key, withdraw: true })).status).toBe(200)
    expect((await s.warnings(one)).warnings[0]!.acknowledged).toBeNull()
    expect((await ask(programmer, 'POST', `${s.base}/acknowledgements`, { key })).status).toBe(200)
    expect((await ask(programmer, 'PATCH', `${s.base}/placements/${two}`, { spaceId: s.hall.spaceId, startsAt: JAN_26 + 20 * HOUR + 40 * MINUTE, version: await version(s.planId) })).status).toBe(200)
    expect((await s.warnings(one)).warnings.map(w => [w.kind, w.acknowledged])).toEqual([['changeover', null]])

    const hard = await ask(programmer, 'POST', `${s.base}/acknowledgements`, { key: `space-taken:${one},${two}@1-2` })
    expect(hard.body.code).toBe('programme-planning.warning.hard')
  })

  it('warns outside the entry\'s windows, of a need the space lacks, and notes a preference met or a need preferred', async () => {
    const s = await stage('Needs hall')
    const [piano, haze] = [await need('piano'), await need('haze-allowed')]
    const entryId = await s.accepted('Recital', 90)
    const entry = `/api/programme-planning/entries/${entryId}`
    expect((await ask(programmer, 'PATCH', entry, { getInMinutes: 60 })).status).toBe(200)
    expect((await ask(programmer, 'PUT', `${entry}/windows`, { windows: [
      { kind: 'can', startsAt: JAN_26 + 18 * HOUR, endsAt: JAN_26 + 23 * HOUR },
      { kind: 'prefer', startsAt: JAN_26 + 18 * HOUR, endsAt: JAN_26 + 22 * HOUR },
    ] })).status).toBe(200)
    expect((await ask(programmer, 'PUT', `${entry}/needs`, { needs: [{ termId: piano, level: 'required' }, { termId: haze, level: 'preferred' }] })).status).toBe(200)

    const early = await s.place(entryId, JAN_26 + 18 * HOUR + 30 * MINUTE)
    const read = await s.warnings(early)
    expect(read.warnings.map(w => [w.kind, w.note])).toEqual([['window', false], ['need', false], ['need-note', true]])
    expect(read.preferMet).toBe(false)

    expect((await ask(programmer, 'PATCH', `/api/programme-planning/spaces/${s.hall.spaceId}`, { featureIds: [piano] })).status).toBe(200)
    expect((await ask(programmer, 'PATCH', `${s.base}/placements/${early}`, { spaceId: s.hall.spaceId, startsAt: JAN_26 + 19 * HOUR + 30 * MINUTE, version: await version(s.planId) })).status).toBe(200)
    const moved = await s.warnings(early)
    expect(moved.warnings.map(w => w.kind)).toEqual(['need-note'])
    expect(moved.preferMet).toBe(true)
  })
})
