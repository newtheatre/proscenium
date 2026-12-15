// PP-24: declined and withdrawn entries go, with their windows, needs, choices, pencils and placements,
// once the retention period has passed since they were decided; nothing else is touched. Shortening
// the period says in its confirmation how many would go.
import { describe, expect, it } from 'vitest'
import { createUnit, newId } from '#kit'
import { call, env, inContext, rows, server } from '../../../../tests/integration/helpers'
import sweep from '../../server/tasks/sweep-unsuccessful'
import notesGet from '../../server/api/programme-planning/retention/notes.get'
import { programmer, req, season, setting, started, venue } from './stage'

const DAY = 86_400_000
const runTask = () => inContext(async () => {
  const unit = createUnit()
  await sweep(unit.view(), { dueAt: Date.now() })
  await unit.commit()
}, { kind: 'job' })

async function entry(planId: string, title: string, state: string, decidedDaysAgo: number | null): Promise<string> {
  const id = (await req(programmer, 'POST', `/api/programme-planning/plans/${planId}/entries`, { title, kind: 'visiting', minutes: 60 })).body.entryId as string
  const decidedAt = decidedDaysAgo === null ? null : Date.now() - decidedDaysAgo * DAY
  await rows('UPDATE programme_planning_entries SET state = ?, decided_at = ? WHERE id = ?', state, decidedAt, id)
  return id
}

async function withChildren(entryId: string, spaceId: string) {
  const at = Date.now() + 30 * DAY
  await env.DB.batch([
    env.DB.prepare('INSERT INTO programme_planning_entry_windows (id, entry_id, kind, starts_at, ends_at, created_at, updated_at) VALUES (?, ?, \'can\', ?, ?, 0, 0)').bind(newId('ppew'), entryId, at, at + DAY),
    env.DB.prepare('INSERT INTO programme_planning_entry_needs (entry_id, term_id, level, created_at, updated_at) SELECT ?, id, \'required\', 0, 0 FROM core_terms LIMIT 1').bind(entryId),
    env.DB.prepare('INSERT INTO programme_planning_pencils (id, entry_id, space_id, starts_at, ends_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 0, 0)').bind(newId('pppc'), entryId, spaceId, at, at + 3_600_000),
  ])
}

const left = (ids: string[]) => rows<{ id: string }>(`SELECT id FROM programme_planning_entries WHERE id IN (${ids.map(() => '?').join(', ')}) ORDER BY title`, ...ids)
const children = async (entryId: string) => (await rows<{ n: number }>(`SELECT
  (SELECT count(*) FROM programme_planning_entry_windows WHERE entry_id = ?1) + (SELECT count(*) FROM programme_planning_entry_needs WHERE entry_id = ?1)
  + (SELECT count(*) FROM programme_planning_pencils WHERE entry_id = ?1) AS n`, entryId))[0]!.n

describe('keeping unsuccessful entries only as long as needed', () => {
  it('deletes declined and withdrawn entries decided before the period, with what hangs off them', async () => {
    await setting('programme-planning.retention.unsuccessful', 365 * 86_400)
    const s = await season()
    const planId = await started(s.slug)
    const { spaceId } = await venue('Retention Hall')
    const oldDeclined = await entry(planId, 'A old declined', 'declined', 400)
    const oldWithdrawn = await entry(planId, 'B old withdrawn', 'withdrawn', 400)
    const freshDeclined = await entry(planId, 'C fresh declined', 'declined', 30)
    const oldCandidate = await entry(planId, 'D old candidate', 'candidate', null)
    await withChildren(oldDeclined, spaceId)
    await withChildren(oldWithdrawn, spaceId)
    await withChildren(freshDeclined, spaceId)
    expect(await children(oldDeclined)).toBe(3)

    await runTask()

    expect(await left([oldDeclined, oldWithdrawn, freshDeclined, oldCandidate])).toEqual([{ id: freshDeclined }, { id: oldCandidate }])
    expect(await children(oldDeclined)).toBe(0)
    expect(await children(oldWithdrawn)).toBe(0)
    expect(await children(freshDeclined)).toBe(3)
    expect(await rows('SELECT action FROM core_audit WHERE record_type = \'core.task\' AND record_id = \'programme-planning.sweep-unsuccessful\'')).not.toEqual([])
  })

  it('follows a shortened period at the next run', async () => {
    const s = await season()
    const planId = await started(s.slug)
    const declined = await entry(planId, 'Shortened', 'declined', 200)
    await setting('programme-planning.retention.unsuccessful', 365 * 86_400)
    await runTask()
    expect(await left([declined])).toEqual([{ id: declined }])
    await setting('programme-planning.retention.unsuccessful', 182 * 86_400)
    await runTask()
    expect(await left([declined])).toEqual([])
  })

  it('says in the confirmation how many entries a shorter period would delete', async () => {
    const app = server({ 'GET /api/programme-planning/retention/notes': notesGet })
    const notes = async (days: number) => {
      const response = await call(app, 'GET', `/api/programme-planning/retention/notes?value=${days * 86_400}`, { actor: programmer })
      expect(response.status).toBe(200)
      return (await response.json() as { notes: Record<string, string> }).notes[String(days * 86_400)]!
    }
    const going = (text: string) => Number(/^(\d+) /.exec(text)?.[1] ?? 0)
    const planId = await started((await season()).slug)
    const before = going(await notes(182))
    await entry(planId, 'Counted', 'declined', 200)
    await entry(planId, 'Not counted', 'candidate', null)
    expect(going(await notes(182))).toBe(before + 1)
    expect(await notes(36_500)).toBe('No declined or withdrawn entry was decided longer ago than this, so nothing is deleted yet.')
  })
})
