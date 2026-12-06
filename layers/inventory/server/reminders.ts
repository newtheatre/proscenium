// The daily reminders (R1, R3, R4): a loan due back soon, a loan overdue and then every few days,
// and hired-in kit going back to its owner. `last_reminded_on` and each message's dedupe key keep a
// second run on the same day from telling anyone twice.
import { sql, type SQL } from 'drizzle-orm'
import { all, nowMs, useSetting, type UnitView } from '#kit'
import { holdersOf, notify, operatingDayOf, type NotifyRecipient } from '#modules/core'
import { dayText, loanFacts, tellBorrowers } from './messages'

type DayKey = 'inventory.loans.remind-before' | 'inventory.loans.overdue-every' | 'inventory.hired-in.remind-before'
const days = async (key: DayKey): Promise<number> => Math.round((await useSetting(key) as number) / 86_400) // not-policy: seconds in a day

// R1: once as the loan comes within remind-before of its date, again if a new date brings it back in.
const dueSoon = (today: string, before: number): SQL => sql`o.state = 'out' AND o.due_back_on >= ${today} AND o.due_back_on <= date(${today}, '+' || ${before} || ' days')
  AND (o.last_reminded_on IS NULL OR o.last_reminded_on < date(o.due_back_on, '-' || ${before} || ' days'))`

// R1: the first day it is late, then every overdue-every days.
const overdue = (today: string, every: number): SQL => sql`o.state = 'out' AND o.due_back_on < ${today}
  AND (o.last_reminded_on IS NULL OR o.last_reminded_on <= o.due_back_on OR o.last_reminded_on <= date(${today}, '-' || ${every} || ' days'))`

async function remind(unit: UnitView, type: string, where: SQL, today: string): Promise<number> {
  const loans = await loanFacts(where)
  if (!loans.length) return 0
  const key = type === 'inventory.loan-due' ? (l: { id: string, dueBackOn: string }) => `due:${l.id}:${l.dueBackOn}` : (l: { id: string }) => `overdue:${l.id}:${today}`
  await tellBorrowers(unit, type, loans.map(loan => ({ loan, dedupeKey: key(loan), variables: { department: loan.department, due: loan.due, loan: loan.id } })))
  unit.add(sql`UPDATE inventory_loans AS o SET last_reminded_on = ${today} WHERE ${where}`)
  return loans.length
}

/** R4: each hired-in or borrowed-in item due back to its owner soon, told once for each date. */
async function remindHiredIn(unit: UnitView, today: string): Promise<number> {
  const before = await days('inventory.hired-in.remind-before')
  const items = await all<{ id: string, tag: string, name: string, owner_name: string | null, owner_due_back_on: string, department_id: string }>(
    `SELECT i.id, i.tag, i.name, i.owner_name, i.owner_due_back_on, c.department_id FROM inventory_items i JOIN inventory_categories c ON c.id = i.category_id
     WHERE i.ownership IN ('hired-in', 'borrowed-in') AND i.state <> 'disposed' AND i.owner_due_back_on >= ? AND i.owner_due_back_on <= date(?, '+' || ? || ' days')
     ORDER BY i.id`, today, today, before)
  const holders = new Map<string, string[]>()
  const to: NotifyRecipient[] = []
  for (const item of items) {
    if (!holders.has(item.department_id)) holders.set(item.department_id, await holdersOf('inventory.item.edit', ['inventory.department', item.department_id]))
    const variables = { kit: `${item.name} (${item.tag})`, owner: item.owner_name || 'its owner', due: await dayText(item.owner_due_back_on), item: item.id }
    for (const accountId of holders.get(item.department_id)!)
      to.push({ accountId, variables, dedupeKey: `hired-in:${item.id}:${item.owner_due_back_on}`, subject: ['inventory.item', item.id] })
  }
  if (to.length) await notify(unit, 'inventory.hired-in-due', { to })
  return items.length
}

export async function remindLoans(unit: UnitView): Promise<{ due: number, overdue: number, hiredIn: number }> {
  const today = await operatingDayOf(nowMs())
  const before = await days('inventory.loans.remind-before')
  const due = before > 0 ? await remind(unit, 'inventory.loan-due', dueSoon(today, before), today) : 0
  const late = await remind(unit, 'inventory.loan-overdue', overdue(today, await days('inventory.loans.overdue-every')), today)
  return { due, overdue: late, hiredIn: await remindHiredIn(unit, today) }
}
