// The sweep (part 3, "Sweeps and reminders"), every 15 minutes: finished calls become Done, long-past drafts go, people
// are reminded (N4) and nudged (A2), unconfirmed rooms flagged (B6) and old calls' people forgotten. Each is safe to repeat.
import { sql } from 'drizzle-orm'
import { all, nowMs, retentionSeconds, useDb, useSetting, type UnitView } from '#kit'
import { holdersOf, notify } from '#modules/core'
import { callPeople } from './db/schema'
import { giveUpRoom } from './rooms'
import { callTexts, lineFor, type Person } from './telling'
import { callWords } from './words'

const NUDGE_BEFORE = 48 * 3_600_000 // not-policy: rule A2's 48 hours
const FORGET_BATCH = 50 // not-policy: a sweep's batch of calls, within one unit

/** Published calls whose end has passed become Done. */
async function finish(unit: UnitView, at: number): Promise<number> {
  const ended = await all<{ id: string }>('SELECT id FROM rehearsals_calls WHERE state = \'published\' AND ends_at <= ? ORDER BY id', at)
  if (!ended.length) return 0
  unit.add(sql`UPDATE rehearsals_calls SET state = 'done', updated_at = ${at} WHERE state = 'published' AND ends_at <= ${at}`)
  unit.audit(ended.map(c => ({ action: 'update' as const, record: ['rehearsals.call', c.id] as [string, string], detail: { state: 'done' } })))
  return ended.length
}

/** A draft whose start passed more than rehearsals.drafts.expire-after ago is deleted with its room booking. */
async function expire(unit: UnitView, at: number): Promise<number> {
  const cutoff = at - (await useSetting('rehearsals.drafts.expire-after') as number) * 1000 // not-policy: seconds to milliseconds
  const drafts = await all<{ id: string }>('SELECT id FROM rehearsals_calls WHERE state = \'draft\' AND starts_at < ? ORDER BY id', cutoff)
  if (!drafts.length) return 0
  for (const d of drafts) await giveUpRoom(unit, d.id, null)
  const gone = sql`call_id IN (SELECT id FROM rehearsals_calls WHERE state = 'draft' AND starts_at < ${cutoff})`
  unit.add(sql`DELETE FROM rehearsals_call_units WHERE ${gone}`)
  unit.add(sql`DELETE FROM rehearsals_call_people WHERE ${gone}`)
  unit.add(sql`DELETE FROM rehearsals_calls WHERE state = 'draft' AND starts_at < ${cutoff}`)
  unit.audit(drafts.map(d => ({ action: 'delete' as const, record: ['rehearsals.call', d.id] as [string, string], detail: { expired: true } })))
  return drafts.length
}

interface Due { call_id: string, account_id: string, from_at: number | null, until_at: number | null, called_at: number }

/** Messages of one type to people grouped by call, each with their own line about it. */
async function tellEach(unit: UnitView, type: string, due: Due[], key: (d: Due) => string): Promise<void> {
  const byCall = new Map<string, Due[]>()
  for (const d of due) byCall.set(d.call_id, [...byCall.get(d.call_id) ?? [], d])
  const texts = await callTexts([...byCall.keys()])
  for (const [callId, people] of byCall) {
    const text = texts.get(callId)!
    const to = await Promise.all(people.map(async (d) => {
      const person: Person = { accountId: d.account_id, fromAt: d.from_at, untilAt: d.until_at }
      return { accountId: d.account_id, dedupeKey: key(d), variables: { yours: await lineFor(text, person) } }
    }))
    const w = text.words
    await notify(unit, type, { to, variables: { production: w.production, call: w.call, when: w.when, slug: w.slug, callId }, subject: ['rehearsals.call', callId] })
  }
}

const DUE = `SELECT p.call_id, p.account_id, p.from_at, p.until_at, coalesce(p.from_at, c.starts_at) AS called_at
  FROM rehearsals_call_people p JOIN rehearsals_calls c ON c.id = p.call_id WHERE c.state = 'published'`

/** N4: everyone called who has not said they cannot come, rehearsals.reminders.before their own call time; zero sends none. */
async function remind(unit: UnitView, at: number): Promise<number> {
  const before = (await useSetting('rehearsals.reminders.before') as number) * 1000 // not-policy: seconds to milliseconds
  if (before <= 0) return 0
  const due = await all<Due>(`${DUE} AND p.response <> 'cannot' AND coalesce(p.from_at, c.starts_at) > ? AND coalesce(p.from_at, c.starts_at) <= ? ORDER BY p.call_id, p.account_id`, at, at + before)
  await tellEach(unit, 'rehearsals.call.reminder', due, d => `reminder:${d.call_id}:${d.called_at}`)
  return due.length
}

/** A2: with rehearsals.calls.ask-to-confirm on, one nudge to each person who has not answered 48 hours before. */
async function nudge(unit: UnitView, at: number): Promise<number> {
  if (!await useSetting('rehearsals.calls.ask-to-confirm')) return 0
  const due = await all<Due>(`${DUE} AND p.response = 'none' AND c.starts_at > ? AND c.starts_at <= ? ORDER BY p.call_id, p.account_id`, at, at + NUDGE_BEFORE)
  await tellEach(unit, 'rehearsals.call.confirm-nudge', due, d => `nudge:${d.call_id}`)
  return due.length
}

/** B6: a published call whose room is still requested within rehearsals.rooms.warn-before; its managers hear once for each time and room. */
async function unconfirmed(unit: UnitView, at: number): Promise<number> {
  const before = (await useSetting('rehearsals.rooms.warn-before') as number) * 1000 // not-policy: seconds to milliseconds
  const due = await all<{ id: string, starts_at: number, bookable_id: string | null }>('SELECT id, starts_at, bookable_id FROM rehearsals_calls WHERE state = \'published\' AND room_state = \'requested\' AND starts_at > ? AND starts_at <= ? ORDER BY id', at, at + before)
  for (const { id, starts_at, bookable_id } of due) {
    const managers = await holdersOf('rehearsals.schedule.manage', ['rehearsals.call', id])
    if (!managers.length) continue
    const w = await callWords(id)
    await notify(unit, 'rehearsals.manager.room-unconfirmed', { to: managers, variables: { production: w.production, call: w.call, when: w.when, room: w.room || 'The room', slug: w.slug, callId: id }, dedupeKey: `room-unconfirmed:${id}:${starts_at}:${bookable_id}`, subject: ['rehearsals.call', id] })
  }
  return due.length
}

/** Part 3's retention: a call that ended over rehearsals.attendance.keep-for ago loses its people rows; the call stays. */
async function forget(unit: UnitView, at: number): Promise<number> {
  const cut = at - (await retentionSeconds(callPeople))! * 1000 // not-policy: seconds to milliseconds
  const due = sql`SELECT c.id FROM rehearsals_calls c WHERE c.state <> 'draft' AND c.ends_at < ${cut}
    AND EXISTS (SELECT 1 FROM rehearsals_call_people p WHERE p.call_id = c.id) ORDER BY c.ends_at, c.id LIMIT ${FORGET_BATCH}`
  const calls = await useDb().all<{ id: string }>(due)
  if (!calls.length) return 0
  unit.add(sql`DELETE FROM rehearsals_call_people WHERE call_id IN (${due})`)
  unit.audit(calls.map(c => ({ action: 'delete' as const, record: ['rehearsals.call', c.id] as [string, string], detail: { people: 'forgotten' } })))
  return calls.length
}

export async function sweep(unit: UnitView): Promise<{ done: number, expired: number, reminded: number, nudged: number, unconfirmed: number, forgotten: number }> {
  const at = nowMs()
  return { done: await finish(unit, at), expired: await expire(unit, at), reminded: await remind(unit, at), nudged: await nudge(unit, at), unconfirmed: await unconfirmed(unit, at), forgotten: await forget(unit, at) }
}
