// A person's own calls (part 3, rules V1 and A1; RH-31, RH-32): what they are called to, with their own
// times, place and running order, and their answer, seen or cannot come, which tells the managers.
import { sql } from 'drizzle-orm'
import { first, inAccountScope, nowMs, refuse, useDb, useSetting, type Actor, type UnitView } from '#kit'
import { holdersOf, notify, placeOf } from '#modules/core'
import { callWords } from './words'
import type { CallState, RoomState } from '../shared/states'
import type { MyCall, OtherCalled, Response, ResponseInput } from '../shared/mine'

const WEEK = 7 * 86_400_000 // not-policy: how far back "my rehearsals" shows calls that have ended

interface Row { id: string, production_id: string, production: string, slug: string, kind: string, title: string | null, starts_at: number, ends_at: number, from_at: number | null, until_at: number | null, space: string | null, venue: string | null, room: string | null, place: string | null, room_state: RoomState, state: CallState, notes: string | null, cancel_note: string | null, version: number, told_version: number, first_told_version: number, response: Response, response_note: string | null }

/** V1: the published, cancelled and finished calls a person is called to, from a week ago on, by their own time. */
export async function myCalls(accountId: string): Promise<MyCall[]> {
  const since = nowMs() - WEEK
  const mine = inAccountScope('p.account_id', accountId)
  const rows = await useDb().all<Row>(sql`SELECT c.id, c.production_id, pr.title AS production, pr.slug, t.label AS kind, c.title, c.starts_at, c.ends_at, p.from_at, p.until_at,
      s.name AS space, v.name AS venue, k.name AS room, c.place, c.room_state, c.state, c.notes, c.cancel_note, c.version, p.told_version, p.first_told_version, p.response, p.response_note
    FROM rehearsals_call_people p JOIN rehearsals_calls c ON c.id = p.call_id JOIN core_productions pr ON pr.id = c.production_id JOIN core_terms t ON t.id = c.kind_term_id
      LEFT JOIN spaces_bookables k ON k.id = c.bookable_id LEFT JOIN core_spaces s ON s.id = k.space_id LEFT JOIN core_venues v ON v.id = s.venue_id
    WHERE ${mine} AND c.state IN ('published', 'cancelled', 'done') AND c.ends_at > ${since}
    ORDER BY coalesce(p.from_at, c.starts_at), c.id`)
  const order = await useDb().all<{ call_id: string, label: string, name: string | null, at_local: string | null }>(sql`SELECT cu.call_id, u.label, u.name, cu.at_local
    FROM rehearsals_call_units cu JOIN rehearsals_units u ON u.id = cu.unit_id
    WHERE cu.call_id IN (SELECT p.call_id FROM rehearsals_call_people p JOIN rehearsals_calls c ON c.id = p.call_id WHERE ${mine} AND c.state IN ('published', 'cancelled', 'done') AND c.ends_at > ${since})
    ORDER BY cu.call_id, cu.sort`)
  return rows.map(r => ({
    id: r.id, productionId: r.production_id, production: r.production, slug: r.slug, kind: r.kind, title: r.title, startsAt: r.starts_at, endsAt: r.ends_at,
    fromAt: r.from_at, untilAt: r.until_at, place: r.space && r.venue ? placeOf(r.space, r.venue) : r.room ?? r.place ?? '', roomState: r.room_state, state: r.state,
    notes: r.notes, cancelNote: r.cancel_note, response: r.response, responseNote: r.response_note,
    order: order.filter(o => o.call_id === r.id).map(o => ({ label: o.label, name: o.name, atLocal: o.at_local })),
    // Changed only since the person was first told, so someone added after a change hears it as new (R7).
    changed: r.state === 'published' && r.told_version >= 0 && r.version > r.first_told_version && r.response === 'none',
  }))
}

/** V2: who else is called to one of the person's calls, or null while the team sees only its own calls. */
export async function othersCalled(accountId: string, callId: string): Promise<OtherCalled[] | null> {
  const mine = inAccountScope('p.account_id', accountId)
  const own = await useDb().all<{ team_sees: string | null }>(sql`SELECT s.team_sees FROM rehearsals_call_people p JOIN rehearsals_calls c ON c.id = p.call_id
      JOIN rehearsals_schedules s ON s.id = c.schedule_id
    WHERE p.call_id = ${callId} AND ${mine} AND c.state IN ('published', 'cancelled', 'done')`)
  const row = own[0] ?? refuse('core.not-found', 'You are not called to this rehearsal.', { status: 404 })
  if ((row.team_sees ?? await useSetting('rehearsals.schedule.team-sees')) !== 'full') return null
  const rows = await useDb().all<{ name: string, from_at: number | null, until_at: number | null }>(sql`SELECT a.name, p.from_at, p.until_at
    FROM rehearsals_call_people p JOIN rehearsals_calls c ON c.id = p.call_id JOIN core_accounts a ON a.id = p.account_id
    WHERE p.call_id = ${callId} AND NOT (${mine}) ORDER BY coalesce(p.from_at, c.starts_at), a.name`)
  return rows.map(r => ({ name: r.name, fromAt: r.from_at, untilAt: r.until_at }))
}

/** A1: the person's answer to a published call that has not ended; cannot come tells the managers at once. */
export async function respond(unit: UnitView, actor: Actor, callId: string, input: ResponseInput): Promise<{ response: string }> {
  const accountId = actor.accountId ?? refuse('core.auth.required', 'Sign in first.', { status: 401 })
  const own = await useDb().all<{ id: string, account_id: string, response: string, state: string, ends_at: number }>(sql`SELECT p.id, p.account_id, p.response, c.state, c.ends_at
    FROM rehearsals_call_people p JOIN rehearsals_calls c ON c.id = p.call_id WHERE p.call_id = ${callId} AND ${inAccountScope('p.account_id', accountId)}`)
  const row = own[0] ?? refuse('core.not-found', 'You are not called to this rehearsal.', { status: 404 })
  if (row.state !== 'published' || row.ends_at <= nowMs()) refuse('rehearsals.closed', 'This call has ended or been cancelled.', { status: 409 })
  const note = input.response === 'cannot' ? input.note : null
  unit.add(sql`UPDATE rehearsals_call_people SET response = ${input.response}, response_note = ${note}, responded_at = ${nowMs()}, updated_at = ${nowMs()} WHERE id = ${row.id}`)
  unit.audit({ action: 'update', record: ['rehearsals.call', callId], detail: { response: input.response } })
  if (input.response === 'cannot' && row.response !== 'cannot') await tellManagers(unit, callId, row.account_id, note)
  return { response: input.response }
}

async function tellManagers(unit: UnitView, callId: string, accountId: string, note: string | null): Promise<void> {
  const managers = await holdersOf('rehearsals.schedule.manage', ['rehearsals.call', callId])
  if (!managers.length) return
  const [words, person] = await Promise.all([callWords(callId), first<{ name: string }>('SELECT name FROM core_accounts WHERE id = ?', accountId)])
  await notify(unit, 'rehearsals.manager.cannot-come', {
    to: managers,
    variables: { production: words.production, call: words.call, when: words.when, person: person?.name ?? 'Someone called', note: note ? `"${note}"` : 'They left no note.', slug: words.slug, callId },
    subject: ['rehearsals.call', callId],
  })
}
