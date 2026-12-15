// L8 after a change to the day: due_back_at is the close of due_back_on's operating day, so a new day
// start or time zone re-derives it for every loan not yet back, in one statement over the dates in use.
import { sql } from 'drizzle-orm'
import { nowMs, useDb, type UnitView } from '#kit'
import { dayBounds } from '#modules/core'

const OPEN = sql`('draft', 'requested', 'approved', 'out')`

export async function followDayRule(unit: UnitView): Promise<void> {
  const days = await useDb().all<{ day: string }>(sql`SELECT DISTINCT due_back_on AS day FROM inventory_loans WHERE state IN ${OPEN}`)
  if (!days.length) return
  const closes: Record<string, number> = {}
  for (const { day } of days) closes[day] = (await dayBounds(day)).end
  unit.add(sql`UPDATE inventory_loans AS o SET due_back_at = m.value, updated_at = ${nowMs()}
    FROM json_each(${JSON.stringify(closes)}) AS m WHERE o.due_back_on = m.key AND o.state IN ${OPEN} AND o.due_back_at <> m.value`)
  unit.audit({ action: 'update', record: ['core.setting', 'core.locale.day-start'], detail: { loanDays: days.length } })
}
