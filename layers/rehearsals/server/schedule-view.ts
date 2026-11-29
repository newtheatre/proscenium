// What someone sees of a production's schedule (part 3, "Who sees what"; rules V1 to V3): managers and
// viewers see everything, the team its published calls, the whole of them or only their own as the schedule says.
import { sql } from 'drizzle-orm'
import { can, inAccountScope, localDate, nowMs, useDb, useSetting, type Actor } from '#kit'
import { ageStatuses, placeOf } from '#modules/core'
import { getSchedule, type Schedule } from './schedules'
import { sheetsOf } from './sheet-view'
import type { ATTENDANCE, CallState, RoomState } from '../shared/states'

type Attendance = typeof ATTENDANCE[number]

export interface SeenCall {
  id: string
  kindTermId: string
  title: string | null
  startsAt: number
  endsAt: number
  bookableId: string | null
  /** The room's name, as the people called see it. */
  room: string | null
  place: string | null
  roomState: RoomState
  state: CallState
  version: number
  notes: string | null
  privateNotes?: string | null
  units: { unitId: string, label: string, name: string | null, atLocal: string | null }[]
  /** B6: published, its room still requested, inside rehearsals.rooms.warn-before. */
  roomUnconfirmed: boolean
  people: SeenPerson[]
}
/** `clash` (W2, W3), `underEighteen` (W6) and `attendance` (A4) reach only the people who run calls. */
interface SeenPerson { accountId: string, source: 'unit' | 'added', fromAt: number | null, untilAt: number | null, clash?: boolean, underEighteen?: boolean, attendance?: Attendance | null }
/** `sheets` (P6) reach only those who may view the whole schedule. */
export interface SeenSchedule { schedule: (Pick<Schedule, 'id' | 'firstDate' | 'lastDate' | 'state'> & { teamSees: 'full' | 'own' }) | null, canView: boolean, calls: SeenCall[], sheets: Awaited<ReturnType<typeof sheetsOf>>, /** A3: whether attendance is taken, for those who run calls. */ attendance: boolean }

interface Row { id: string, room_name: string | null, space_name: string | null, venue_name: string | null, kind_term_id: string, title: string | null, starts_at: number, ends_at: number, bookable_id: string | null, place: string | null, room_state: RoomState, state: CallState, version: number, notes: string | null, private_notes: string | null }

interface PersonRow { call_id: string, account_id: string, source: 'unit' | 'added', from_at: number | null, until_at: number | null, clash: number, attendance: Attendance | null }

/** W6: `<call>:<account>` for each person under 18 on the date of a call they are called to. */
async function underEighteen(calls: Row[], people: PersonRow[]): Promise<Set<string>> {
  const out = new Set<string>()
  const dateOf = new Map(await Promise.all(calls.map(async c => [c.id, await localDate(c.starts_at)] as const)))
  for (const date of new Set(dateOf.values())) {
    const on = people.filter(p => dateOf.get(p.call_id) === date)
    const ages = await ageStatuses(on.map(p => p.account_id), date)
    for (const p of on) if (ages.get(p.account_id) === 'under-18') out.add(`${p.call_id}:${p.account_id}`)
  }
  return out
}

export async function scheduleFor(actor: Actor, productionId: string): Promise<SeenSchedule> {
  const schedule = await getSchedule(productionId)
  const canView = !!(await can(actor, 'rehearsals.schedule.view', ['core.production', productionId])).allowed
  if (!schedule) return { schedule: null, canView, calls: [], sheets: [], attendance: false }
  const teamSees = schedule.teamSees ?? await useSetting('rehearsals.schedule.team-sees') as 'full' | 'own'
  const me = actor.accountId ?? ''
  const mine = sql`c.id IN (SELECT call_id FROM rehearsals_call_people WHERE ${inAccountScope('account_id', me)})`
  const seen = canView ? sql`` : sql`AND c.state IN ('published', 'cancelled') ${teamSees === 'own' ? sql`AND ${mine}` : sql``}`
  const rows = await useDb().all<Row>(sql`SELECT c.*, k.name AS room_name, s.name AS space_name, v.name AS venue_name FROM rehearsals_calls c
    LEFT JOIN spaces_bookables k ON k.id = c.bookable_id LEFT JOIN core_spaces s ON s.id = k.space_id LEFT JOIN core_venues v ON v.id = s.venue_id
    WHERE c.schedule_id = ${schedule.id} ${seen} ORDER BY c.starts_at, c.id`)
  const ofSchedule = sql`call_id IN (SELECT id FROM rehearsals_calls WHERE schedule_id = ${schedule.id})`
  const units = await useDb().all<{ call_id: string, unit_id: string, label: string, name: string | null, at_local: string | null }>(
    sql`SELECT cu.call_id, cu.unit_id, u.label, u.name, cu.at_local FROM rehearsals_call_units cu JOIN rehearsals_units u ON u.id = cu.unit_id WHERE cu.${ofSchedule} ORDER BY cu.call_id, cu.sort`)
  const everyone = canView || teamSees === 'full'
  const people = await useDb().all<PersonRow>(
    sql`SELECT call_id, account_id, source, from_at, until_at, clash, attendance FROM rehearsals_call_people WHERE ${ofSchedule} ${everyone ? sql`` : sql`AND ${inAccountScope('account_id', me)}`} ORDER BY call_id, account_id`)
  const runs = !!(await can(actor, 'rehearsals.schedule.manage', ['core.production', productionId])).allowed
  const young = runs ? await underEighteen(rows, people) : null
  const warnBefore = (await useSetting('rehearsals.rooms.warn-before') as number) * 1000 // not-policy: seconds to milliseconds
  const seenPerson = (p: PersonRow): SeenPerson => ({
    accountId: p.account_id, source: p.source, fromAt: p.from_at, untilAt: p.until_at,
    ...(young ? { clash: !!p.clash, underEighteen: young.has(`${p.call_id}:${p.account_id}`), attendance: p.attendance } : {}),
  })
  const calls = rows.map((r): SeenCall => ({
    id: r.id, kindTermId: r.kind_term_id, title: r.title, startsAt: r.starts_at, endsAt: r.ends_at, bookableId: r.bookable_id, place: r.place,
    room: r.space_name && r.venue_name ? placeOf(r.space_name, r.venue_name) : r.room_name,
    roomState: r.room_state, state: r.state, version: r.version, notes: r.notes, ...(canView ? { privateNotes: r.private_notes } : {}),
    roomUnconfirmed: r.state === 'published' && r.room_state === 'requested' && r.starts_at > nowMs() && r.starts_at - nowMs() <= warnBefore,
    units: units.filter(u => u.call_id === r.id).map(u => ({ unitId: u.unit_id, label: u.label, name: u.name, atLocal: u.at_local })),
    people: people.filter(p => p.call_id === r.id).map(seenPerson),
  }))
  return { schedule: { id: schedule.id, firstDate: schedule.firstDate, lastDate: schedule.lastDate, state: schedule.state, teamSees }, canView, calls, sheets: canView ? await sheetsOf(schedule.id) : [], attendance: runs && !!await useSetting('rehearsals.attendance.enabled') }
}
