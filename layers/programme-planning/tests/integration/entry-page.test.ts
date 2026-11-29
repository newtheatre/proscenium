// Screen 6 (PP-02, W6, W8): an entry's details changed, its windows and tech needs replaced as sets,
// and what the page reads back; a decided entry's title is its production's.
import { describe, expect, it } from 'vitest'
import { newId } from '#kit'
import type { Actor } from '#kit'
import { call, inContext, rows, server } from '../../../../tests/integration/helpers'
import entryGet from '../../server/api/programme-planning/entries/[entry]/index.get'
import entryPatch from '../../server/api/programme-planning/entries/[entry]/index.patch'
import windowsPut from '../../server/api/programme-planning/entries/[entry]/windows.put'
import needsPut from '../../server/api/programme-planning/entries/[entry]/needs.put'
import decisionPost from '../../server/api/programme-planning/plans/[id]/entries/[entry]/[decision].post'
import { TECH_NEED } from '../../shared/plans'
import { looker, programmer, req, season, started } from './stage'

const app = server({
  'GET /api/programme-planning/entries/:entry': entryGet,
  'PATCH /api/programme-planning/entries/:entry': entryPatch,
  'PUT /api/programme-planning/entries/:entry/windows': windowsPut,
  'PUT /api/programme-planning/entries/:entry/needs': needsPut,
  'POST /api/programme-planning/plans/:id/entries/:entry/:decision': decisionPost,
})

async function ask<T = any>(actor: Actor, method: string, path: string, body?: unknown): Promise<{ status: number, body: T }> {
  const response = await call(app, method, path, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}
const HOUR = 3_600_000
const JAN_19 = Date.UTC(2027, 0, 19)

async function need(slug: string): Promise<string> {
  const { ensureVocabularies } = await import('../../../core/server/vocabularies/service')
  await inContext(() => ensureVocabularies('programme-planning'))
  return (await rows<{ id: string }>('SELECT id FROM core_terms WHERE vocabulary_key = ? AND slug = ?', TECH_NEED, slug))[0]!.id
}

describe('the entry page (screen 6)', () => {
  it('changes details, replaces windows and needs, and reads them back', async () => {
    const planId = await started((await season()).slug)
    const entryId = (await req(programmer, 'POST', `/api/programme-planning/plans/${planId}/entries`, { title: 'Late Show', kind: 'visiting', minutes: 60 })).body.entryId
    const path = `/api/programme-planning/entries/${entryId}`
    const before = (await rows<{ version: number }>('SELECT version FROM programme_planning_plans WHERE id = ?', planId))[0]!.version

    expect((await ask(looker, 'PATCH', path, { getInMinutes: 30 })).status).toBe(403)
    expect((await ask(programmer, 'PATCH', path, { getInMinutes: 30, getOutMinutes: 15, performancesWanted: 2, rightsStatus: 'needed', staffNote: 'Needs a late slot' })).status).toBe(200)
    const windows = [{ kind: 'can', startsAt: JAN_19 + 18 * HOUR, endsAt: JAN_19 + 23 * HOUR }, { kind: 'cannot', startsAt: JAN_19 + 48 * HOUR, endsAt: JAN_19 + 72 * HOUR }]
    expect((await ask(programmer, 'PUT', `${path}/windows`, { windows })).status).toBe(200)
    const [piano, haze] = [await need('piano'), await need('haze-allowed')]
    expect((await ask(programmer, 'PUT', `${path}/needs`, { needs: [{ termId: piano, level: 'required' }, { termId: haze, level: 'preferred' }] })).status).toBe(200)

    const read = await ask(programmer, 'GET', path)
    expect(read.status, JSON.stringify(read.body)).toBe(200)
    expect(read.body.entry).toEqual(expect.objectContaining({ title: 'Late Show', getInMinutes: 30, getOutMinutes: 15, performancesWanted: 2, rightsStatus: 'needed', staffNote: 'Needs a late slot' }))
    expect(read.body.windows.map((w: { kind: string, startsAt: number }) => [w.kind, w.startsAt])).toEqual([['can', JAN_19 + 18 * HOUR], ['cannot', JAN_19 + 48 * HOUR]])
    expect(read.body.needs).toEqual([{ termId: piano, label: 'Piano', level: 'required' }, { termId: haze, label: 'Haze allowed', level: 'preferred' }])
    expect(read.body.may.manage).toBe(true)
    expect((await ask(looker, 'GET', path)).status).toBe(403)
    expect((await rows<{ version: number }>('SELECT version FROM programme_planning_plans WHERE id = ?', planId))[0]!.version).toBe(before + 3)

    expect((await ask(programmer, 'PUT', `${path}/windows`, { windows: [windows[0]] })).status).toBe(200)
    expect(await rows('SELECT kind FROM programme_planning_entry_windows WHERE entry_id = ?', entryId)).toEqual([{ kind: 'can' }])
    const backwards = await ask(programmer, 'PUT', `${path}/windows`, { windows: [{ kind: 'can', startsAt: JAN_19 + HOUR, endsAt: JAN_19 }] })
    expect(backwards.status).toBe(422)
    const other = (await rows<{ id: string }>('SELECT id FROM core_terms WHERE vocabulary_key <> ? AND retired_at IS NULL LIMIT 1', TECH_NEED))[0]!.id
    expect((await ask(programmer, 'PUT', `${path}/needs`, { needs: [{ termId: other, level: 'required' }] })).body.code).toBe('programme-planning.entry.need')
  })

  it('leaves an accepted entry\'s title to its production, and a declined one unchangeable', async () => {
    const planId = await started((await season()).slug)
    const add = async (title: string) => (await req(programmer, 'POST', `/api/programme-planning/plans/${planId}/entries`, { title, kind: 'own', minutes: 90 })).body.entryId as string
    const [yes, no] = [await add('Taken'), await add('Turned away')]
    const version = async () => (await rows<{ version: number }>('SELECT version FROM programme_planning_plans WHERE id = ?', planId))[0]!.version
    expect((await ask(programmer, 'POST', `/api/programme-planning/plans/${planId}/entries/${yes}/accept`, { version: await version() })).status).toBe(200)
    expect((await ask(programmer, 'POST', `/api/programme-planning/plans/${planId}/entries/${no}/decline`, { version: await version() })).status).toBe(200)
    expect((await ask(programmer, 'PATCH', `/api/programme-planning/entries/${yes}`, { title: 'Renamed' })).body.code).toBe('programme-planning.entry.production-owns')
    expect((await ask(programmer, 'PATCH', `/api/programme-planning/entries/${yes}`, { getOutMinutes: 20 })).status).toBe(200)
    expect((await ask(programmer, 'PATCH', `/api/programme-planning/entries/${no}`, { getOutMinutes: 20 })).body.code).toBe('programme-planning.entry.closed')
    expect((await ask(programmer, 'GET', `/api/programme-planning/entries/${no}`)).body.may.manage).toBe(false)
  })
})
