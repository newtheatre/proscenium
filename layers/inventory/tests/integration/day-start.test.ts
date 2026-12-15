// L8 after a change to the day: a loan's due_back_at is the close of its due date's operating day, so
// changing core.locale.day-start or the time zone re-derives it for every loan not yet back.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId } from '#kit'
import { deliver, inContext, rows } from '../../../../tests/integration/helpers'
import { dayBounds } from '../../../core/server/calendar'
import { at, day, ready, shelf, type Shelf } from './stage'

let s: Shelf

async function loan(state: string, due: string, dueAt: number): Promise<string> {
  const id = newId('kln')
  await rows(`INSERT INTO inventory_loans (id, department_id, kind, state, responsible_account_id, starts_at, due_back_on, due_back_at, created_at, updated_at)
    VALUES (?, ?, 'member', ?, ?, ?, ?, ?, 0, 0)`, id, s.departmentId, state, newId('acc'), at(0), due, dueAt)
  return id
}
const dueAt = async (id: string) => (await rows<{ due_back_at: number }>('SELECT due_back_at FROM inventory_loans WHERE id = ?', id))[0]!.due_back_at
const dayStart = (value: string) => inContext(async () => {
  const unit = createUnit()
  await changeSetting(unit.view(), 'core.locale.day-start', value, { confirm: true })
  await unit.commit()
})

beforeAll(async () => {
  await ready()
  s = await shelf()
})
afterAll(async () => {
  await dayStart('04:00')
  await deliver()
})

describe('due dates after the day changes (L8)', () => {
  it('moves the close of each open loan\'s due day to the new day start, and leaves finished loans alone', async () => {
    const before = await inContext(() => dayBounds(day(3)))
    const [out, approved, returned] = [await loan('out', day(3), before.end), await loan('approved', day(5), before.end), await loan('returned', day(3), before.end)]
    await dayStart('06:00')
    await deliver()
    const after = await inContext(async () => [(await dayBounds(day(3))).end, (await dayBounds(day(5))).end])
    expect(after[0]).toBe(before.end + 2 * 3_600_000) // not-policy: two hours later in milliseconds
    expect(await dueAt(out)).toBe(after[0])
    expect(await dueAt(approved)).toBe(after[1])
    expect(await dueAt(returned)).toBe(before.end)
  })
})
