// M6 (AV-19): a meeting arranged for one production's groups carries that production as its context
// and shows on the production's schedule; other productions', cancelled ones and others do not.
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock, type Actor, type UnitView } from '#kit'
import { inContext, rows, setModule } from '../../../../tests/integration/helpers'
import { arrange, contextOf } from '../../server/meetings'
import entries from '../../server/contributions/productions.schedule-entry/meetings'

const NOV_24 = Date.UTC(2026, 10, 24, 9)
const run = <T>(fn: (unit: UnitView) => Promise<T>) => inContext(async () => {
  const unit = createUnit()
  const out = await fn(unit.view())
  await unit.commit()
  return out
})

async function account(name: string): Promise<string> {
  const id = newId('acc')
  await rows('INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, ?, \'self\', ?)', id, name, NOV_24)
  return id
}

/** A decided poll by `organiser` for these groups, with `people` asked. */
async function poll(organiser: string, groupIds: string[], people: string[]): Promise<string> {
  const id = newId('avfd')
  await rows('INSERT INTO availability_finds (id, title, length_minutes, group_refs, answers_by, state, created_by, created_at, updated_at) VALUES (?, \'Read-through\', 90, ?, ?, \'decided\', ?, ?, ?)', id, JSON.stringify(groupIds), NOV_24, organiser, NOV_24, NOV_24)
  for (const p of people) await rows('INSERT INTO availability_find_people (find_id, account_id, created_at, updated_at) VALUES (?, ?, ?, ?)', id, p, NOV_24, NOV_24)
  return id
}

beforeAll(async () => {
  setClock(NOV_24)
  await setModule('availability', true)
  await run(unit => changeSetting(unit, 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true }))
})

describe('meetings on a production\'s schedule (M6)', () => {
  it('takes one production as the context only when every group is of it', () => {
    expect(contextOf(['productions.team:prd_1', 'productions.department:prd_1:lighting', 'productions.position:prd_1:pos_2'])).toBe('productions.production:prd_1')
    expect(contextOf(['productions.team:prd_1', 'productions.team:prd_2'])).toBeNull()
    expect(contextOf(['productions.team:prd_1', 'crews:meet'])).toBeNull()
    expect(contextOf([])).toBeNull()
  })

  it('shows a meeting arranged from a poll of one production\'s groups on that production\'s schedule, while it stands', async () => {
    const [organiser, ana] = [await account('Olu Organiser'), await account('Ana Actor')]
    const find = await poll(organiser, ['productions.team:prd_hamlet', 'productions.department:prd_hamlet:sound'], [ana])
    const other = await poll(organiser, ['productions.team:prd_lear'], [ana])
    const actor = { accountId: organiser } as Actor
    const input = { title: 'Production meeting', date: '2027-01-12', start: 1080, end: 1170, place: 'Green room', notes: null, groupIds: [], accountIds: [] }
    const { meetingId } = await run(unit => arrange(unit, actor, { ...input, findId: find }))
    await run(unit => arrange(unit, actor, { ...input, title: 'Lear meeting', findId: other }))
    expect(await rows('SELECT context_ref FROM availability_meetings WHERE id = ?', meetingId)).toEqual([{ context_ref: 'productions.production:prd_hamlet' }])

    const read = (from: string, to: string) => inContext(() => entries.read('prd_hamlet', from, to))
    expect(await read('2027-01-11', '2027-01-13')).toEqual([{ at: Date.UTC(2027, 0, 12, 18), endsAt: Date.UTC(2027, 0, 12, 19, 30), title: 'Production meeting', kind: 'meeting' }])
    expect(await read('2027-01-13', '2027-01-20')).toEqual([])
    await rows('UPDATE availability_meetings SET state = \'cancelled\' WHERE id = ?', meetingId)
    expect(await read('2027-01-11', '2027-01-13')).toEqual([])
  })
})
