// Warnings on a call (part 3, rules W1 to W7 and F2): reckoned on every save of its time or lineup,
// returned beside the answer and never a refusal. Busy time (W2) and another commitment (W3) set `clash`.
import { sql } from 'drizzle-orm'
import { theatreTimeZone, useDb, useSetting, type Actor, type UnitView } from '#kit'
import { instantOfLocal, localDateOf, previousDate } from '#kit/clock'
import { levels } from '#modules/availability'
import { ageStatuses } from '#modules/core'
import { personsBusy } from '#modules/person-busy'
import type { CallWarning } from '../shared/warnings'

export interface Reckoned { id: string, productionId: string, startsAt: number, endsAt: number, firstDate: string, lastDate: string }
export interface CalledPerson { accountId: string, fromAt: number | null, untilAt: number | null }
interface Span { from: number, to: number }
interface Context { call: Reckoned, people: CalledPerson[], own: Map<string, Span>, date: string, zone: string }

const HOUR = 3_600_000 // not-policy: unit of time
const overlaps = (a: Span, b: Span) => a.from < b.to && b.from < a.to
const ids = (list: string[]) => JSON.stringify(list)

/** W1 and W5: the call outside the rehearsal period, or ending after the latest end. */
async function callTimes({ call, date, zone }: Context): Promise<CallWarning[]> {
  const out: CallWarning[] = []
  if (date < call.firstDate || date > call.lastDate) out.push({ rule: 'W1', accountId: null })
  const latest = await useSetting('rehearsals.calls.latest-end') as string
  if (call.endsAt > instantOfLocal(date, latest, zone)) out.push({ rule: 'W5', accountId: null })
  return out
}

/** W2 and F2: stated busy over a person's own time warns, and maybe gives the softer note. */
async function stated({ call, people, own }: Context, viewer: Actor): Promise<CallWarning[]> {
  if (!people.length || !viewer.accountId) return []
  const { blocks } = await levels({ accountIds: people.map(p => p.accountId) }, call.startsAt, call.endsAt, viewer)
  const out: CallWarning[] = []
  for (const p of people) {
    const theirs = blocks.filter(b => b.accountId === p.accountId && overlaps(b, own.get(p.accountId)!))
    const block = theirs.find(b => b.level === 'busy') ?? theirs.find(b => b.level === 'maybe')
    if (block) out.push({ rule: 'W2', accountId: p.accountId, level: block.level as 'busy' | 'maybe', from: block.from, to: block.to })
  }
  return out
}

/** W3: commitments elsewhere, leaving out this call and Availability's stated time (already W2). */
async function elsewhere({ call, people, own }: Context): Promise<CallWarning[]> {
  if (!people.length) return []
  const rows = await personsBusy(people.map(p => p.accountId), call.startsAt, call.endsAt)
  return rows
    .filter(r => !(r.source === 'availability' && r.kind === 'unavailable') && r.record?.id !== call.id && overlaps(r, own.get(r.accountId)!))
    .map(r => ({ rule: 'W3' as const, accountId: r.accountId, labelKey: r.labelKey, from: r.from, to: r.to }))
}

/** W4: a person's own hours across this production's calls that day, this one included. */
async function longDays({ call, people, own, date, zone }: Context): Promise<CallWarning[]> {
  if (!people.length) return []
  const most = (await useSetting('rehearsals.calls.max-hours-a-day') as number) * 1000 // not-policy: seconds to milliseconds
  const [dayFrom, dayTo] = [instantOfLocal(date, '00:00', zone), instantOfLocal(previousDate(date, -1), '00:00', zone)]
  const named = sql`p.account_id IN (SELECT value FROM json_each(${ids(people.map(p => p.accountId))}))` // exact-account: ids of the people being called
  const others = await useDb().all<{ account_id: string, from_at: number, until_at: number }>(sql`SELECT p.account_id, coalesce(p.from_at, c.starts_at) AS from_at, coalesce(p.until_at, c.ends_at) AS until_at
    FROM rehearsals_call_people p JOIN rehearsals_calls c ON c.id = p.call_id
    WHERE c.production_id = ${call.productionId} AND c.id != ${call.id} AND c.state IN ('draft', 'published') AND c.starts_at >= ${dayFrom} AND c.starts_at < ${dayTo} AND ${named}`)
  const out: CallWarning[] = []
  for (const p of people) {
    const span = own.get(p.accountId)!
    const total = others.filter(o => o.account_id === p.accountId).reduce((sum, o) => sum + o.until_at - o.from_at, span.to - span.from)
    if (total > most) out.push({ rule: 'W4', accountId: p.accountId, hours: Math.round(total / HOUR * 10) / 10 }) // not-policy: one decimal place
  }
  return out
}

/** W6 and W7: under 18 on the call's date, and finishing after core.under-18.latest-finish once it is set. */
async function underEighteen({ people, own, date, zone }: Context): Promise<CallWarning[]> {
  if (!people.length) return []
  const ages = await ageStatuses(people.map(p => p.accountId), date)
  const finish = await useSetting('core.under-18.latest-finish') as string | null
  const out: CallWarning[] = []
  for (const p of people.filter(p => ages.get(p.accountId) === 'under-18')) {
    out.push({ rule: 'W6', accountId: p.accountId })
    if (finish && own.get(p.accountId)!.to > instantOfLocal(date, finish, zone)) out.push({ rule: 'W7', accountId: p.accountId })
  }
  return out
}

/** Every warning on the call as it will be saved, with the people it calls, in rule order. */
export async function warningsFor(call: Reckoned, people: CalledPerson[], viewer: Actor): Promise<CallWarning[]> {
  const zone = await theatreTimeZone()
  const own = new Map(people.map(p => [p.accountId, { from: p.fromAt ?? call.startsAt, to: p.untilAt ?? call.endsAt }]))
  const context: Context = { call, people, own, date: localDateOf(call.startsAt, zone), zone }
  const found = await Promise.all([callTimes(context), stated(context, viewer), elsewhere(context), longDays(context), underEighteen(context)])
  return found.flat().sort((a, b) => a.rule.localeCompare(b.rule) || (a.accountId ?? '').localeCompare(b.accountId ?? ''))
}

/** W2 (busy) and W3 set `clash` on the person called, and a save without them clears it. */
export function markClashes(unit: UnitView, callId: string, warnings: CallWarning[]): void {
  const clashing = [...new Set(warnings.filter(w => w.rule === 'W3' || (w.rule === 'W2' && w.level === 'busy')).map(w => w.accountId!))]
  const named = sql`account_id IN (SELECT value FROM json_each(${ids(clashing)}))` // exact-account: ids read from these rows
  unit.add(sql`UPDATE rehearsals_call_people SET clash = CASE WHEN ${named} THEN 1 ELSE 0 END WHERE call_id = ${callId} AND clash != CASE WHEN ${named} THEN 1 ELSE 0 END`)
}
