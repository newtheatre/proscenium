// PD-25 and part 5's prompts: a royalty return due (three days before and on the day) and hired
// materials due back (within the task reminder period), each to the holders of licence.manage on the production.
import { today, useSetting, wordsFrom, all, type UnitView } from '#kit'
import { holdersOf, notify } from '#modules/core'
import catalogue from '../i18n/en-GB.json'
import { addDays } from './task-dates'
import { dateWords } from './reminders'

const say = wordsFrom(catalogue)
const RETURN_NOTICE_DAYS = 3 // not-policy: part 5's "3 days before", a rule of the spec
const DAY = 86_400 // not-policy: seconds in a day
const ROYALTY = 'l.state = \'granted\' AND l.fee_basis IN (\'per-performance\', \'royalty\', \'royalty-with-minimum\')'

interface ReturnDue { id: string, productionId: string, production: string, dueOn: string }
interface MaterialDue { productionId: string, production: string, description: string, quantity: number, dueOn: string }

/** Royalty returns not yet sent, due by `until` (from `from` when given). */
export function returnsDue(until: string, from?: string): Promise<ReturnDue[]> {
  return all<ReturnDue>(`SELECT l.id, l.production_id AS productionId, cp.title AS production, l.return_due_on AS dueOn
    FROM productions_licences l JOIN core_productions cp ON cp.id = l.production_id
    WHERE ${ROYALTY} AND l.return_sent_on IS NULL AND l.return_due_on IS NOT NULL AND l.return_due_on <= ? AND l.return_due_on >= ?
    ORDER BY l.return_due_on, cp.title, l.id`, until, from ?? '0000-01-01')
}

/** Hired materials not yet returned, due back by `until`. */
export function materialsDue(until: string): Promise<MaterialDue[]> {
  return all<MaterialDue>(`SELECT l.production_id AS productionId, cp.title AS production, m.description, m.quantity, m.due_back_on AS dueOn
    FROM productions_licence_materials m JOIN productions_licences l ON l.id = m.licence_id JOIN core_productions cp ON cp.id = l.production_id
    WHERE m.returned_on IS NULL AND m.due_back_on IS NOT NULL AND m.due_back_on <= ?
    ORDER BY m.due_back_on, cp.title, m.description`, until)
}

/** Each production's licence managers, asked once per production. */
async function managersOf(productionIds: string[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>()
  for (const id of new Set(productionIds)) out.set(id, await holdersOf('productions.licence.manage', ['core.production', id]))
  return out
}

/** Daily: a royalty return due in three days or today is told to the production's licence managers, once a day each. */
export async function remindReturns(unit: UnitView): Promise<number> {
  const on = await today()
  const soon = addDays(on, RETURN_NOTICE_DAYS)
  const due = (await returnsDue(soon, on)).filter(r => r.dueOn === on || r.dueOn === soon)
  if (!due.length) return 0
  const date = await dateWords()
  const managers = await managersOf(due.map(r => r.productionId))
  const to = due.flatMap(r => managers.get(r.productionId)!.map(accountId => ({
    accountId,
    variables: { production: r.production, when: r.dueOn === on ? say('productions.returns.today') : say('productions.returns.on', { date: date(r.dueOn) }) },
    dedupeKey: `return-due:${r.id}:${on}`,
  })))
  if (to.length) await notify(unit, 'productions.licence.return-due', { to })
  return to.length
}

/** Daily: each licence manager hears once of every hired material due back within the reminder period; 0 days is off. */
export async function remindMaterials(unit: UnitView): Promise<number> {
  const before = Math.round((await useSetting('productions.tasks.remind-before') as number) / DAY)
  if (before <= 0) return 0
  const on = await today()
  const due = await materialsDue(addDays(on, before))
  if (!due.length) return 0
  const date = await dateWords()
  const managers = await managersOf(due.map(m => m.productionId))
  const lines = new Map<string, string[]>()
  for (const m of due) {
    const line = say(m.dueOn < on ? 'productions.materials.overdue-line' : 'productions.materials.line', { description: m.description, quantity: m.quantity, production: m.production, date: date(m.dueOn) })
    for (const accountId of managers.get(m.productionId)!) lines.set(accountId, [...lines.get(accountId) ?? [], line])
  }
  if (lines.size) await notify(unit, 'productions.materials.due-back', { to: [...lines].map(([accountId, list]) => ({ accountId, variables: { list: list.join('\n') }, dedupeKey: `materials:${on}` })) })
  return lines.size
}
