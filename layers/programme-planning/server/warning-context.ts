// The warnings' context for each board space, read once per board or review (W13).
import { all, can } from '#kit'
import type { Actor } from '#kit'
import { turnaroundMs } from '#modules/core'
import { PERSON_BUSY_MAX_DAYS, personsBusy } from '#modules/person-busy'
import type { BusyRow } from '#modules/person-busy'
import type { BusyElsewhere, SpaceContext } from './warnings'
import { acknowledged, pencilFacts, placedFacts, spaceRules } from './warning-facts'
import type { PlacedFacts } from './warning-facts'

const DAY_MS = 86_400_000 // not-policy: a day in milliseconds
type Window = { from: number, to: number }

export async function contextsFor(planId: string, spaces: readonly { id: string, exclusive: number | boolean }[], actor: Actor, window?: Window): Promise<Map<string, SpaceContext>> {
  const [placed, pencilled, rules, acks, gap] = [await placedFacts(planId), await pencilFacts(planId), await spaceRules(spaces.map(s => s.id)), await acknowledged(planId), await turnaroundMs()]
  const elsewhere = await busyElsewhere(planId, [...placed.values(), ...pencilled.values()], actor, window)
  return new Map(spaces.map(s => [s.id, { ...rules.get(s.id)!, exclusive: !!s.exclusive, turnaroundMs: gap, placed, pencilled, acknowledged: acks, elsewhere }]))
}

/** W7: what holds the placements' people elsewhere over the window, widened by every get-in and get-out. */
async function busyElsewhere(planId: string, placed: readonly PlacedFacts[], actor: Actor, window?: Window): Promise<BusyElsewhere> {
  const facts = placed.filter(f => !window || (f.to + f.getOutMs > window.from && f.from - f.getInMs < window.to))
  const people = [...new Set(facts.flatMap(f => f.people))]
  const seesNames = (await can(actor, 'programme-planning.entry.view', ['programme-planning.plan', planId])).allowed
  const busy = new Map<string, BusyRow[]>()
  const names = new Map<string, string | null>()
  const pencils = new Map<string, string>()
  if (!people.length) return { busy, names, pencils }
  const from = Math.min(...facts.map(f => f.from - f.getInMs))
  const to = Math.max(...facts.map(f => f.to + f.getOutMs))
  for (let at = from; at < to; at += PERSON_BUSY_MAX_DAYS * DAY_MS) {
    for (const row of await personsBusy(people, at, Math.min(to, at + PERSON_BUSY_MAX_DAYS * DAY_MS))) {
      const list = busy.get(row.accountId) ?? []
      if (!list.some(r => r.from === row.from && r.record?.id === row.record?.id && r.source === row.source)) list.push(row)
      busy.set(row.accountId, list)
    }
  }
  const pencilled = await all<{ id: string, entryId: string }>('SELECT c.id, c.entry_id AS entryId FROM programme_planning_pencils c JOIN programme_planning_entries e ON e.id = c.entry_id WHERE e.plan_id = ?', planId)
  for (const p of pencilled) pencils.set(p.id, p.entryId)
  if (seesNames) {
    for (const a of await all<{ id: string, name: string | null }>('SELECT id, name FROM core_accounts WHERE id IN (SELECT value FROM json_each(?))', JSON.stringify(people))) names.set(a.id, a.name)
  }
  return { busy, names, pencils }
}
