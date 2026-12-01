// AV-24: a production workspace's Availability tab. The person's own busy and maybe times from today to
// the production's last performance, and the open requests asking them that belong to the production.
import { sql } from 'drizzle-orm'
import { inAccountScope, lineage, notSetAside, useDb, useSetting } from '#kit'
import { listPerformances } from '#modules/core'
import type { AskedState, Unmarked } from '../shared/levels'
import { addDays } from '../shared/grid'
import { entryDates } from './entries'
import { nextDate, resolveDay } from './levels'
import { rowsOf } from './reading'

const DAYS_MAX = 62 // not-policy: rule F2's widest window
const NO_SHOWS = 27 // not-policy: four weeks when the production has no dates still to come

interface AskedRow { id: string, title: string, due_on: string, state: AskedState, source_ref: string | null, group_refs: string }

/** A request belongs to the production when it asks one of its groups, or its source sits under the production. */
async function belongs(r: AskedRow, productionId: string): Promise<boolean> {
  const groups = JSON.parse(r.group_refs) as string[]
  if (groups.some(g => g === `productions.team:${productionId}` || g.startsWith(`productions.department:${productionId}:`) || g.startsWith(`productions.position:${productionId}:`))) return true
  const at = r.source_ref?.lastIndexOf(':') ?? -1
  if (!r.source_ref || at < 1) return false
  const chain = await lineage({ type: r.source_ref.slice(0, at), id: r.source_ref.slice(at + 1) })
  return chain.some(c => c.type === 'core.production' && c.id === productionId)
}

async function lastDay(productionId: string, today: string): Promise<string> {
  const shows = (await listPerformances({ productionId })).filter(p => p.state !== 'cancelled' && p.operatingDay >= today)
  const last = shows.length ? shows.map(p => p.operatingDay).sort().at(-1)! : addDays(today, NO_SHOWS)
  const furthest = addDays(today, DAYS_MAX - 1)
  return last > furthest ? furthest : last
}

export async function productionTab(accountId: string, productionId: string) {
  const { today } = await entryDates()
  const to = await lastDay(productionId, today)
  const rows = (await rowsOf([accountId], today, to)).get(accountId)!
  const unmarked = rows.unmarked ?? await useSetting('availability.entry.unmarked-default') as Unmarked
  const days: { date: string, pieces: ReturnType<typeof resolveDay> }[] = []
  for (let date = today; date <= to; date = nextDate(date)) {
    const pieces = resolveDay(date, rows, { unmarked, showReason: () => true, own: true }).filter(p => p.level === 'busy' || p.level === 'maybe')
    if (pieces.length) days.push({ date, pieces })
  }
  const asked = await useDb().all<AskedRow>(sql`SELECT r.id, r.title, r.due_on, p.state, r.source_ref, r.group_refs FROM availability_request_people p JOIN availability_requests r ON r.id = p.request_id
    WHERE ${inAccountScope('p.account_id', accountId)} AND r.state = 'open' AND p.state <> 'withdrawn' AND ${notSetAside('availability_request_people', 'p.rowid')} ORDER BY r.due_on, r.id`)
  const mine = (await Promise.all(asked.map(async r => await belongs(r, productionId) ? r : null))).filter(r => r !== null)
  return { from: today, to, unmarked, days, requests: mine.map(r => ({ id: r.id, title: r.title, dueOn: r.due_on, state: r.state })) }
}
