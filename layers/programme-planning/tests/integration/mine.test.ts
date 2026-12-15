// Screen 12, PP-22: My entries shows a person their own entries, each state, and the slots they have
// been told of; a slot not yet told, or no longer on, is not shown, and nobody sees another's.
import { describe, expect, it } from 'vitest'
import { newId } from '#kit'
import { call, env, inContext, person, rows, server } from '../../../../tests/integration/helpers'
import mineGet from '../../server/api/programme-planning/mine.get'
import count from '../../server/contributions/core.count/mine'
import { production, programmer, req, season, started, venue } from './stage'

const app = server({ 'GET /api/programme-planning/mine': mineGet })
const applicant = person([], { name: 'Ava Applicant' })
const stranger = person([], { name: 'Sam Stranger' })
const mine = async (who: ReturnType<typeof person>) => (await (await call(app, 'GET', '/api/programme-planning/mine', { actor: who, headers: { 'idempotency-key': newId('req') } })).json() as any).entries

describe('my entries (screen 12)', () => {
  it('shows the applicant their entries, states and told slots only', async () => {
    for (const who of [applicant, stranger]) await rows('INSERT OR IGNORE INTO core_accounts (id, name, origin, created_at) VALUES (?, ?, \'self\', 0)', who.accountId, who.name)
    const s = await season()
    const planId = await started(s.slug)
    const add = async (title: string) => (await req(programmer, 'POST', `/api/programme-planning/plans/${planId}/entries`, { title, kind: 'own' })).body.entryId as string
    const [shown, waiting] = [await add('Told Show'), await add('Waiting Show')]
    const place = await venue('Mine Hall')
    const prod = await production(s.id, { title: 'Told Show' })
    await rows('UPDATE programme_planning_entries SET applicant_account_id = ? WHERE id IN (?, ?)', applicant.accountId, shown, waiting)
    await rows('UPDATE programme_planning_entries SET state = \'accepted\', production_id = ? WHERE id = ?', prod, shown)
    const perf = async (state: string, told: string | null, at: number) => {
      const id = newId('perf')
      await env.DB.prepare('INSERT INTO core_performances (id, production_id, venue_id, space_id, starts_at, ends_at, operating_day, state, created_at) VALUES (?, ?, ?, ?, ?, ?, \'2027-01-12\', ?, 0)').bind(id, prod, place.venueId, place.spaceId, at, at + 7_200_000, state).run()
      await env.DB.prepare('INSERT INTO programme_planning_placements (performance_id, entry_id, told_fingerprint, created_at, updated_at) VALUES (?, ?, ?, 0, 0)').bind(id, shown, told).run()
    }
    const JAN_12 = Date.UTC(2027, 0, 12, 19)
    await perf('scheduled', 'f1', JAN_12)
    await perf('scheduled', null, JAN_12 + 86_400_000)
    await perf('draft', 'f2', JAN_12 + 2 * 86_400_000)

    const listed = await mine(applicant)
    expect(listed.map((e: any) => [e.title, e.state, e.slots.length]).sort()).toEqual([['Told Show', 'accepted', 1], ['Waiting Show', 'candidate', 0]])
    expect(listed.find((e: any) => e.id === shown).slots[0]).toMatchObject({ startsAt: JAN_12, space: expect.any(String), venue: 'Mine Hall' })
    expect(await mine(stranger)).toEqual([])
    expect(listed.map((e: any) => e.responseId)).toEqual([null, null])
    await rows('UPDATE programme_planning_entries SET source_ref = \'forms:response:fres_mine\' WHERE id = ?', waiting)
    expect((await mine(applicant)).find((e: any) => e.id === waiting).responseId).toBe('fres_mine')
    expect(await inContext(() => count.value(applicant as any))).toBe(2)
    expect(await inContext(() => count.value(stranger as any))).toBe(0)
  })
})
