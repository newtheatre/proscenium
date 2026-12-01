// E6 and E8: an entry withdrawn by something outside the board. An applicant erased takes their candidates
// off it, pencils and all; a production cancelled in core withdraws its accepted entry, placements kept.
import { describe, expect, it } from 'vitest'
import { newId } from '#kit'
import { call, deliver, inContext, person, rows, server } from '../../../../tests/integration/helpers'
import { eraseAccount } from '../../../core/server/identity/erasure'
import cancelPost from '../../../core/server/api/core/productions/[id]/cancel.post'
import { production, programmer, req, season, started, venue } from './stage'

const core = server({ 'POST /api/core/productions/:id/cancel': cancelPost })
const JAN_19 = Date.UTC(2027, 0, 19, 19)
const version = async (planId: string) => (await rows<{ version: number }>('SELECT version FROM programme_planning_plans WHERE id = ?', planId))[0]!.version

async function account(name: string): Promise<string> {
  const id = newId('acc')
  await rows('INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, ?, \'self\', 0)', id, name)
  return id
}

async function entry(planId: string, title: string, applicant: string | null): Promise<string> {
  const entryId = (await req(programmer, 'POST', `/api/programme-planning/plans/${planId}/entries`, { title, kind: 'own', minutes: 60 })).body.entryId as string
  await rows('UPDATE programme_planning_entries SET applicant_account_id = ? WHERE id = ?', applicant, entryId)
  return entryId
}

describe('an entry withdrawn from outside the board', () => {
  it('withdraws an erased applicant\'s candidates with their pencils, and leaves an accepted entry and other people\'s alone (E6)', async () => {
    const s = await season()
    const planId = await started(s.slug)
    const { spaceId } = await venue('Erasure Hall')
    const applicant = await account('Ada Applicant')
    const other = await account('Olu Other')
    const candidate = await entry(planId, 'Erased Hopes', applicant)
    const kept = await entry(planId, 'Someone Else', other)
    const accepted = await entry(planId, 'Already In', applicant)
    await rows('UPDATE programme_planning_entries SET state = \'accepted\', production_id = ?, decided_at = 1 WHERE id = ?', await production(s.id, { title: 'Already In' }), accepted)
    for (const id of [candidate, kept]) {
      await rows('INSERT INTO programme_planning_pencils (id, entry_id, space_id, starts_at, ends_at, option, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, 0, 0)', newId('pppc'), id, spaceId, JAN_19, JAN_19 + 3_600_000)
    }
    const before = await version(planId)

    await inContext(() => eraseAccount(applicant))

    expect(await rows('SELECT title, state, withdrawn_reason FROM programme_planning_entries WHERE id IN (?, ?, ?) ORDER BY title', candidate, kept, accepted)).toEqual([
      { title: 'Already In', state: 'accepted', withdrawn_reason: null },
      { title: 'Erased Hopes', state: 'withdrawn', withdrawn_reason: 'applicant' },
      { title: 'Someone Else', state: 'candidate', withdrawn_reason: null },
    ])
    expect(await rows('SELECT entry_id FROM programme_planning_pencils WHERE entry_id IN (?, ?)', candidate, kept)).toEqual([{ entry_id: kept }])
    expect(await version(planId)).toBeGreaterThan(before)
  })

  it('withdraws an accepted entry when core cancels its production, keeping its placements as history (E8)', async () => {
    const s = await season()
    const planId = await started(s.slug)
    const entryId = await entry(planId, 'Called Off', null)
    const productionId = await production(s.id, { title: 'Called Off', state: 'published' })
    await rows('UPDATE programme_planning_entries SET state = \'accepted\', production_id = ?, decided_at = 1 WHERE id = ?', productionId, entryId)
    const { venueId, spaceId } = await venue('Cancelled Hall')
    const performanceId = newId('perf')
    await rows('INSERT INTO core_performances (id, production_id, venue_id, space_id, starts_at, ends_at, operating_day, state, created_at) VALUES (?, ?, ?, ?, ?, ?, \'2027-01-19\', \'draft\', 0)', performanceId, productionId, venueId, spaceId, JAN_19, JAN_19 + 3_600_000)
    await rows('INSERT INTO programme_planning_placements (performance_id, entry_id, created_at, updated_at) VALUES (?, ?, 0, 0)', performanceId, entryId)
    const [reason] = await rows<{ id: string }>('SELECT id FROM core_terms WHERE vocabulary_key = \'core.cancel-reason\' AND slug = \'other\'')

    const cancelled = await call(core, 'POST', `/api/core/productions/${productionId}/cancel`, { actor: person(['core.production.cancel']), body: { reasonTermId: reason!.id }, headers: { 'idempotency-key': newId('req') } })
    expect(cancelled.status, await cancelled.clone().text()).toBe(200)
    await deliver()

    expect(await rows('SELECT state, withdrawn_reason FROM programme_planning_entries WHERE id = ?', entryId)).toEqual([{ state: 'withdrawn', withdrawn_reason: 'production-cancelled' }])
    expect(await rows('SELECT performance_id FROM programme_planning_placements WHERE entry_id = ?', entryId)).toEqual([{ performance_id: performanceId }])
  })
})
