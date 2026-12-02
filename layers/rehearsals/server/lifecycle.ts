// The team and the production moving on (rules U3 and L1): someone leaving drops off calls from
// their leaving date; a cancelled or withdrawn production cancels its future calls and deletes its drafts, with their rooms.
import { sql } from 'drizzle-orm'
import { all, first, nowMs, type UnitView } from '#kit'
import { inAccountScope } from '#kit/accounts'
import { notify } from '#modules/core'
import { giveUpRoom } from './rooms'
import { boundsOf } from './sheets'
import { callTexts, lineFor, noteChange } from './telling'

const ids = (list: string[]) => JSON.stringify(list)
export const PRODUCTION_CANCELLED = 'The production has been cancelled'

interface Leaving { teamMemberId: string, productionId: string, accountId: string }

/** The instant they stop being called: the start of their leaving day, or now if that has passed; none while they stay on the team. */
async function leavesAt({ teamMemberId, productionId, accountId }: Leaving): Promise<number | null> {
  const row = await first<{ left_on: string | null }>('SELECT left_on FROM productions_team_members WHERE id = ?', teamMemberId)
  if (!row?.left_on) return null
  const stays = await first<{ y: number }>('SELECT 1 AS y FROM productions_team_members WHERE production_id = ? AND account_id = ? AND id <> ? AND (left_on IS NULL OR left_on > ?)', // exact-account: the team row's own account
    productionId, accountId, teamMemberId, row.left_on)
  if (stays) return null
  const { from } = await boundsOf({ coversFrom: row.left_on, coversTo: row.left_on })
  return Math.max(from, nowMs())
}

/** U3: off the units at once, and off every call from their leaving date; published calls tell them they are no longer called. */
export async function leaveTeam(unit: UnitView, leaving: Leaving): Promise<void> {
  const { productionId, accountId } = leaving
  const at = await leavesAt(leaving)
  if (at === null) return
  unit.add(sql`DELETE FROM rehearsals_unit_people WHERE ${inAccountScope('account_id', accountId)}
    AND unit_id IN (SELECT u.id FROM rehearsals_units u JOIN rehearsals_schedules s ON s.id = u.schedule_id WHERE s.production_id = ${productionId})`)
  const calls = await all<{ id: string, schedule_id: string, state: string, version: number, starts_at: number, told_version: number }>(
    `SELECT c.id, c.schedule_id, c.state, c.version, c.starts_at, p.told_version FROM rehearsals_call_people p JOIN rehearsals_calls c ON c.id = p.call_id
      WHERE p.account_id = ? AND c.production_id = ? AND c.state IN ('draft', 'published') AND c.starts_at >= ? ORDER BY c.starts_at`, accountId, productionId, at) // exact-account: the event's own account
  if (!calls.length) return
  const published = calls.filter(c => c.state === 'published')
  unit.add(sql`UPDATE rehearsals_calls SET version = version + 1, updated_at = ${nowMs()} WHERE state = 'published' AND id IN (SELECT value FROM json_each(${ids(published.map(c => c.id))}))`)
  unit.add(sql`DELETE FROM rehearsals_call_people WHERE account_id = ${accountId} AND call_id IN (SELECT value FROM json_each(${ids(calls.map(c => c.id))}))`) // exact-account: the event's own account
  for (const c of published) await noteChange(unit, { callId: c.id, startsAt: c.starts_at, oldVersion: c.version, newVersion: c.version + 1, everyone: false, affected: [], removedTold: c.told_version >= 0 ? [accountId] : [] })
  unit.audit({ action: 'update', record: ['rehearsals.schedule', calls[0]!.schedule_id], detail: { leftTeam: true, calls: calls.length } })
}

/** Each person told about a cancelled call, with the lines of their own calls. */
async function toldOf(callIds: string[]): Promise<Map<string, string[]>> {
  const rows = await all<{ account_id: string, call_id: string, from_at: number | null, until_at: number | null }>(
    `SELECT p.account_id, p.call_id, p.from_at, p.until_at FROM rehearsals_call_people p JOIN rehearsals_calls c ON c.id = p.call_id
      WHERE p.told_version >= 0 AND p.call_id IN (SELECT value FROM json_each(?)) ORDER BY c.starts_at, p.account_id`, ids(callIds))
  const texts = await callTexts([...new Set(rows.map(r => r.call_id))])
  const out = new Map<string, string[]>()
  for (const r of rows) out.set(r.account_id, [...out.get(r.account_id) ?? [], await lineFor(texts.get(r.call_id)!, { accountId: r.account_id, fromAt: r.from_at, untilAt: r.until_at })])
  return out
}

/** L1: every published call not yet started is cancelled in one set and each person told once; drafts go (V3). Rooms are given up. */
export async function closeProduction(unit: UnitView, productionId: string): Promise<void> {
  const at = nowMs()
  const calls = await all<{ id: string, schedule_id: string, state: string, kind_slug: string }>(
    `SELECT c.id, c.schedule_id, c.state, t.slug AS kind_slug FROM rehearsals_calls c JOIN core_terms t ON t.id = c.kind_term_id
      WHERE c.production_id = ? AND c.state IN ('draft', 'published') AND c.starts_at > ?`, productionId, at)
  if (!calls.length) return
  const published = calls.filter(c => c.state === 'published')
  const told = await toldOf(published.map(c => c.id))
  unit.add(sql`UPDATE rehearsals_calls SET state = 'cancelled', cancel_note = ${PRODUCTION_CANCELLED}, cancelled_at = ${at}, version = version + 1, updated_at = ${at}
    WHERE state = 'published' AND starts_at > ${at} AND id IN (SELECT value FROM json_each(${ids(published.map(c => c.id))}))`)
  const drafts = sql`SELECT id FROM rehearsals_calls WHERE state = 'draft' AND id IN (SELECT value FROM json_each(${ids(calls.filter(c => c.state === 'draft').map(c => c.id))}))`
  unit.add(sql`DELETE FROM rehearsals_call_units WHERE call_id IN (${drafts})`)
  unit.add(sql`DELETE FROM rehearsals_call_people WHERE call_id IN (${drafts})`)
  unit.add(sql`DELETE FROM rehearsals_calls WHERE id IN (${drafts})`)
  for (const c of calls) await giveUpRoom(unit, c.id, null)
  const standing = new Set((await all<{ slug: string }>(`SELECT DISTINCT t.slug FROM rehearsals_calls c JOIN core_terms t ON t.id = c.kind_term_id
    WHERE c.production_id = ? AND (c.state = 'done' OR (c.state = 'published' AND c.starts_at <= ?))`, productionId, at)).map(r => r.slug))
  if (published.length) unit.announce('rehearsals.call.cancelled', published.map(c => ({ payload: { callId: c.id, productionId, kindSlug: c.kind_slug, kindRemains: standing.has(c.kind_slug) }, record: ['rehearsals.call', c.id] as const })))
  if (told.size) {
    const words = (await callTexts([published[0]!.id])).get(published[0]!.id)!.words
    await notify(unit, 'rehearsals.production.cancelled', {
      to: [...told].map(([accountId, lines]) => ({ accountId, variables: { calls: lines.map(l => `- ${l}`).join('\n') } })),
      variables: { production: words.production, slug: words.slug },
      dedupeKey: `production-cancelled:${productionId}`,
      subject: ['rehearsals.schedule', calls[0]!.schedule_id],
    })
  }
  unit.audit({ action: 'update', record: ['rehearsals.schedule', calls[0]!.schedule_id], detail: { productionClosed: true, cancelled: published.length, drafts: calls.length - published.length } })
}
